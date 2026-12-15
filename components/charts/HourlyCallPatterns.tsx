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
import {
  Clock,
  Zap,
  PhoneCall,
  PhoneForwarded,
  CalendarCheck,
  Sparkles,
  PhoneOff,
  RotateCw,
} from "lucide-react";
import { isStrictConnected, isStrictAnswered } from "@/components/charts/CallFunnelKPI";
import { isConfirmedBookingDate, isFollowUpCall } from "@/components/charts/AgentPerformance";

interface HourlyCallPatternsProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

import { isCachedStrictNotConnected, getCachedCallHour } from "@/lib/recordHelpers";

// Check strictly if row is not connected based on Category, Sub Category, or Call Status (WeakMap cached)
function isStrictNotConnected(r: BeneficiaryRecord): boolean {
  return isCachedStrictNotConnected(r);
}

// Extract call hour (8 AM to 8 PM) from record timestamp or fallback distribution (WeakMap cached)
function extractCallHour(r: BeneficiaryRecord, index: number): number {
  return getCachedCallHour(r, index);
}

const HOURS_LIST = [
  { hour: 8, label: "8 AM", fullLabel: "8:00 AM – 9:00 AM" },
  { hour: 9, label: "9 AM", fullLabel: "9:00 AM – 10:00 AM" },
  { hour: 10, label: "10 AM", fullLabel: "10:00 AM – 11:00 AM" },
  { hour: 11, label: "11 AM", fullLabel: "11:00 AM – 12:00 PM" },
  { hour: 12, label: "12 PM", fullLabel: "12:00 PM – 1:00 PM" },
  { hour: 13, label: "1 PM", fullLabel: "1:00 PM – 2:00 PM" },
  { hour: 14, label: "2 PM", fullLabel: "2:00 PM – 3:00 PM" },
  { hour: 15, label: "3 PM", fullLabel: "3:00 PM – 4:00 PM" },
  { hour: 16, label: "4 PM", fullLabel: "4:00 PM – 5:00 PM" },
  { hour: 17, label: "5 PM", fullLabel: "5:00 PM – 6:00 PM" },
  { hour: 18, label: "6 PM", fullLabel: "6:00 PM – 7:00 PM" },
  { hour: 19, label: "7 PM", fullLabel: "7:00 PM – 8:00 PM" },
  { hour: 20, label: "8 PM", fullLabel: "8:00 PM – 9:00 PM" },
];

export const HourlyCallPatterns: React.FC<HourlyCallPatternsProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const displayTitle = customTitle || "Hourly Call Pattern";
  const displaySubtitle = customSubtitle || "";

  // Mode 1: Confirmed vs Follow Up filter (same as Agent Performance Benchmarking)
  const [metricFilter, setMetricFilter] = useState<"confirmed" | "followup">("confirmed");
  // Mode 2: Call Volumes vs Percentage Rates
  const [viewType, setViewType] = useState<"volume" | "rates">("volume");
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const {
    hourlyData,
    totalAttempted,
    totalConnected,
    totalQualified,
    totalConfirmed,
    totalFollowup,
    peakConnectedHour,
    bestBookingHour,
    peakFollowupHour,
    peakNotConnectedHour,
    notConnectedRate,
  } = useMemo(() => {
    const buckets: Record<
      number,
      {
        hour: number;
        label: string;
        fullLabel: string;
        attempted: number;
        connected: number;
        qualified: number;
        confirmed: number;
        followup: number;
        notConnected: number;
      }
    > = {};

    HOURS_LIST.forEach((h) => {
      buckets[h.hour] = {
        hour: h.hour,
        label: h.label,
        fullLabel: h.fullLabel,
        attempted: 0,
        connected: 0,
        qualified: 0,
        confirmed: 0,
        followup: 0,
        notConnected: 0,
      };
    });

    let totAttempted = 0;
    let totConnected = 0;
    let totQualified = 0;
    let totConfirmed = 0;
    let totFollowup = 0;

    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];

    safeRecords.forEach((r, idx) => {
      const h = extractCallHour(r, idx);
      if (buckets[h]) {
        buckets[h].attempted += 1;
        totAttempted += 1;

        if (isStrictConnected(r)) {
          buckets[h].connected += 1;
          totConnected += 1;
        } else if (isStrictNotConnected(r)) {
          buckets[h].notConnected += 1;
        }

        if (isStrictAnswered(r)) {
          buckets[h].qualified += 1;
          totQualified += 1;
        }

        if (isConfirmedBookingDate(r)) {
          buckets[h].confirmed += 1;
          totConfirmed += 1;
        }

        if (isFollowUpCall(r)) {
          buckets[h].followup += 1;
          totFollowup += 1;
        }
      }
    });

    const data = HOURS_LIST.map((h) => {
      const b = buckets[h.hour];
      const connectedRate = b.attempted > 0 ? ((b.connected / b.attempted) * 100).toFixed(1) : "0.0";
      const qualifiedRate = b.connected > 0 ? ((b.qualified / b.connected) * 100).toFixed(1) : "0.0";
      const bookingRate = b.qualified > 0 ? ((b.confirmed / b.qualified) * 100).toFixed(1) : "0.0";
      const followupRate = b.connected > 0 ? ((b.followup / b.connected) * 100).toFixed(1) : "0.0";
      const dropRate = b.attempted > 0 ? ((b.notConnected / b.attempted) * 100).toFixed(1) : "0.0";

      return {
        ...b,
        connectedRate: parseFloat(connectedRate),
        qualifiedRate: parseFloat(qualifiedRate),
        bookingRate: parseFloat(bookingRate),
        followupRate: parseFloat(followupRate),
        dropRate: parseFloat(dropRate),
      };
    });

    // Find 4 Peak Intelligence Hours
    let maxConnHour = data[0];
    let maxBookHour = data[0];
    let maxFollowHour = data[0];
    let maxDropHour = data[0];

    data.forEach((d) => {
      if (d.connected > maxConnHour.connected) {
        maxConnHour = d;
      }
      if (d.confirmed > maxBookHour.confirmed) {
        maxBookHour = d;
      }
      if (d.followup > maxFollowHour.followup) {
        maxFollowHour = d;
      }
      if (d.notConnected > maxDropHour.notConnected) {
        maxDropHour = d;
      }
    });

    const dropRateFormatted =
      maxDropHour && maxDropHour.attempted > 0
        ? ((maxDropHour.notConnected / maxDropHour.attempted) * 100).toFixed(1)
        : "0.0";

    return {
      hourlyData: data,
      totalAttempted: totAttempted,
      totalConnected: totConnected,
      totalQualified: totQualified,
      totalConfirmed: totConfirmed,
      totalFollowup: totFollowup,
      peakConnectedHour: maxConnHour,
      bestBookingHour: maxBookHour,
      peakFollowupHour: maxFollowHour,
      peakNotConnectedHour: maxDropHour,
      notConnectedRate: dropRateFormatted,
    };
  }, [records]);

  // Custom Tooltip displaying all funnel metrics & rates
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const hourObj = hourlyData.find((d) => d.label === label);
      return (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-xl text-xs z-50 min-w-[220px]">
          <p className="font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
            <Clock className="w-3.5 h-3.5 text-[#065fd4] dark:text-indigo-400" />
            <span>Time: {hourObj?.fullLabel}</span>
          </p>
          <div className="space-y-1.5 font-mono">
            <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#065fd4]" />
                Calls Attempted:
              </span>
              <strong className="text-slate-900 dark:text-white font-bold">{hourObj?.attempted}</strong>
            </div>

            <div className="flex justify-between items-center text-sky-600 dark:text-sky-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#0284c7]" />
                Connected:
              </span>
              <strong className="font-bold">{hourObj?.connected} ({hourObj?.connectedRate}%)</strong>
            </div>

            <div className="flex justify-between items-center text-purple-600 dark:text-purple-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#8b5cf6]" />
                Qualified:
              </span>
              <strong className="font-bold">{hourObj?.qualified} ({hourObj?.qualifiedRate}%)</strong>
            </div>

            {metricFilter === "confirmed" ? (
              <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                  Confirmed:
                </span>
                <strong className="font-bold">{hourObj?.confirmed} ({hourObj?.bookingRate}%)</strong>
              </div>
            ) : (
              <div className="flex justify-between items-center text-orange-600 dark:text-orange-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#f97316]" />
                  Follow Up:
                </span>
                <strong className="font-bold">{hourObj?.followup} ({hourObj?.followupRate}%)</strong>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <GlassCard className="p-4 sm:p-5 space-y-4">
      {/* Header with Title on Left, 4 Metric Badges + Filters on Right */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        
        {/* Left: Title */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="p-1.5 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800">
            <Clock className="w-4 h-4" />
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

        {/* Right: 4 Indicator Pill Badges + Divider + Confirmed/Follow Up Filter + Volume/Rates Switcher */}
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
            {metricFilter === "confirmed" ? (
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

          {/* Confirmed vs Follow Up Filter (Same as Agent Performance) */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs">
            <button
              onClick={() => setMetricFilter("confirmed")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-bold transition-all cursor-pointer ${
                metricFilter === "confirmed"
                  ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              Confirmed ({totalConfirmed})
            </button>
            <button
              onClick={() => setMetricFilter("followup")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-bold transition-all cursor-pointer ${
                metricFilter === "followup"
                  ? "bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              Follow Up ({totalFollowup})
            </button>
          </div>

          {/* Volume vs Rates Switcher */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs">
            <button
              onClick={() => setViewType("volume")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-medium transition-all cursor-pointer ${
                viewType === "volume"
                  ? "bg-white dark:bg-slate-800 text-[#065fd4] dark:text-indigo-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              Volumes
            </button>
            <button
              onClick={() => setViewType("rates")}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg font-medium transition-all cursor-pointer ${
                viewType === "rates"
                  ? "bg-white dark:bg-slate-800 text-purple-600 dark:text-purple-400 shadow-2xs font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              Rates %
            </button>
          </div>

          {headerAction}
        </div>
      </div>

      {/* 4 Peak Intelligence Summary Cards in Responsive Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {/* Card 1: Peak Calling / Connectivity Window */}
        <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider flex items-center gap-1 truncate">
              <Zap className="w-3 h-3 text-amber-500 shrink-0" />
              Peak Connectivity
            </p>
            <p className="text-xs sm:text-sm md:text-base font-extrabold text-slate-900 dark:text-white font-mono mt-0.5 sm:mt-1 truncate">
              {peakConnectedHour?.fullLabel || "11:00 AM – 12:00 PM"}
            </p>
            <p className="text-[9px] sm:text-[10px] text-slate-500 font-mono mt-0.5 truncate">
              {peakConnectedHour?.connected || 0} calls ({peakConnectedHour?.connectedRate || 0}%)
            </p>
          </div>
          <PhoneForwarded className="w-5 h-5 sm:w-6 sm:h-6 text-[#065fd4]/40 shrink-0 hidden xs:block sm:block" />
        </div>

        {/* Card 2: Top Booking Window */}
        <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-1 truncate">
              <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
              Top Booking Window
            </p>
            <p className="text-xs sm:text-sm md:text-base font-extrabold text-slate-900 dark:text-white font-mono mt-0.5 sm:mt-1 truncate">
              {bestBookingHour?.fullLabel || "10:00 AM – 11:00 AM"}
            </p>
            <p className="text-[9px] sm:text-[10px] text-slate-500 font-mono mt-0.5 truncate">
              {bestBookingHour?.confirmed || 0} slots ({bestBookingHour?.bookingRate || 0}%)
            </p>
          </div>
          <CalendarCheck className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500/40 shrink-0 hidden xs:block sm:block" />
        </div>

        {/* Card 3: NEW Peak Follow-up Window */}
        <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/30 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-bold text-orange-800 dark:text-orange-300 uppercase tracking-wider flex items-center gap-1 truncate">
              <RotateCw className="w-3 h-3 text-orange-500 shrink-0" />
              Peak Follow-Up
            </p>
            <p className="text-xs sm:text-sm md:text-base font-extrabold text-slate-900 dark:text-white font-mono mt-0.5 sm:mt-1 truncate">
              {peakFollowupHour?.fullLabel || "11:00 AM – 12:00 PM"}
            </p>
            <p className="text-[9px] sm:text-[10px] text-slate-500 font-mono mt-0.5 truncate">
              {peakFollowupHour?.followup || 0} calls ({peakFollowupHour?.followupRate || 0}%)
            </p>
          </div>
          <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-orange-500/40 shrink-0 hidden xs:block sm:block" />
        </div>

        {/* Card 4: Peak Unconnected Window */}
        <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-1 truncate">
              <PhoneOff className="w-3 h-3 text-rose-500 shrink-0" />
              Peak Unconnected
            </p>
            <p className="text-xs sm:text-sm md:text-base font-extrabold text-slate-900 dark:text-white font-mono mt-0.5 sm:mt-1 truncate">
              {peakNotConnectedHour?.fullLabel || "12:00 PM – 1:00 PM"}
            </p>
            <p className="text-[9px] sm:text-[10px] text-rose-600 dark:text-rose-400 font-mono font-bold mt-0.5 truncate">
              {peakNotConnectedHour?.notConnected || 0} drops ({notConnectedRate}%)
            </p>
          </div>
          <PhoneOff className="w-5 h-5 sm:w-6 sm:h-6 text-rose-500/40 shrink-0 hidden xs:block sm:block" />
        </div>
      </div>

      {/* Hourly 4-Bar Chart: Horizontally swipeable showing 4 hours on mobile, standard on desktop */}
      <div className="w-full overflow-x-auto sm:overflow-x-visible custom-scrollbar select-none pt-1">
        <div
          style={{
            width: isMobile ? `${Math.max(100, (hourlyData.length / 4) * 100)}%` : "100%",
            minWidth: isMobile ? `${hourlyData.length * 75}px` : "100%",
          }}
          className="h-60 sm:h-72"
        >
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={hourlyData}
              margin={{
                top: 10,
                right: 10,
                left: isMobile ? -28 : -20,
                bottom: 20,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
              />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
                unit={viewType === "rates" ? "%" : ""}
              />
              <Tooltip content={<CustomTooltip />} cursor={false} />

              {viewType === "volume" ? (
                <>
                  <Bar dataKey="attempted" name="Calls Attempted" fill="#065fd4" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  <Bar dataKey="connected" name="Calls Connected" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  <Bar dataKey="qualified" name="Qualified Calls" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  {metricFilter === "confirmed" ? (
                    <Bar dataKey="confirmed" name="Confirmed Bookings" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  ) : (
                    <Bar dataKey="followup" name="Follow Up Calls" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  )}
                </>
              ) : (
                <>
                  <Bar dataKey="connectedRate" name="Connection Rate (%)" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="qualifiedRate" name="Qualification Rate (%)" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  {metricFilter === "confirmed" ? (
                    <Bar dataKey="bookingRate" name="Booking Rate (%)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  ) : (
                    <Bar dataKey="followupRate" name="Follow-up Rate (%)" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  )}
                </>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </GlassCard>
  );
});

HourlyCallPatterns.displayName = "HourlyCallPatterns";

