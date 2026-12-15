"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
  LabelList,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import {
  Repeat,
  Zap,
  CalendarCheck,
  TrendingUp,
  HelpCircle,
  Award,
  PhoneForwarded,
} from "lucide-react";
import { getUniqueBeneficiaryId } from "./CampaignOutcomesBar";

interface CallReattemptsBarProps {
  records: BeneficiaryRecord[];
  selectedFolderId?: string | string[];
  folders?: SurveyFolder[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

interface BookingAttemptBucket {
  id: string;
  name: string;
  shortLabel: string;
  attemptNumber: number;
  count: number;
  percentage: number;
  cumulativeCount: number;
  cumulativePercentage: number;
  color: string;
}

const BUCKET_COLORS = [
  "#3b82f6", // 1st Attempt: Royal Sky Blue
  "#10b981", // 2nd Attempt: Emerald Green
  "#f59e0b", // 3rd Attempt: Amber Orange
  "#8b5cf6", // 4+ Attempts: Violet Purple
];

import { isCachedConfirmedBooking } from "@/lib/recordHelpers";

// Helper to check if a record represents a confirmed appointment booking (Ultra-fast WeakMap cached)
export function isConfirmedBookingRecord(r: BeneficiaryRecord): boolean {
  return isCachedConfirmedBooking(r);
}

// Custom Glassmorphic Tooltip without gray background
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data: BookingAttemptBucket = payload[0].payload;
    if (!data) return null;

    return (
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-xl text-xs z-50 min-w-[220px] space-y-2 animate-in fade-in zoom-in-95 duration-150 pointer-events-none">
        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full shrink-0 shadow-xs"
              style={{ backgroundColor: data.color }}
            />
            <span className="font-bold text-slate-900 dark:text-white text-xs">
              {data.name}
            </span>
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
            style={{
              backgroundColor: `${data.color}15`,
              color: data.color,
            }}
          >
            {data.percentage}% Share
          </span>
        </div>

        <div className="space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
            <span>Booked IPs (Leads):</span>
            <strong className="text-slate-900 dark:text-white font-bold">
              {data.count.toLocaleString("en-IN")}
            </strong>
          </div>

          <div className="flex justify-between items-center text-blue-600 dark:text-indigo-400">
            <span>Share of 100% Bookings:</span>
            <strong className="font-bold">{data.percentage}%</strong>
          </div>

          <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>Cumulative Bookings:</span>
            <span className="font-bold">
              {data.cumulativeCount.toLocaleString("en-IN")} ({data.cumulativePercentage}%)
            </span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const CallReattemptsBar: React.FC<CallReattemptsBarProps> = React.memo(
  ({ records, customTitle, customSubtitle, headerAction }) => {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

    const {
      bucketData,
      totalBookedIPs,
      firstAttemptPct,
      multiAttemptPct,
      multiAttemptCount,
      avgAttemptsToBook,
      bestBucket,
    } = useMemo(() => {
      const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];

      if (safeRecords.length === 0) {
        return {
          bucketData: [],
          totalBookedIPs: 0,
          firstAttemptPct: 0,
          multiAttemptPct: 0,
          multiAttemptCount: 0,
          avgAttemptsToBook: "0.0",
          bestBucket: null,
        };
      }

      // Group records by unique beneficiary ID
      const beneficiaryMap = new Map<string, BeneficiaryRecord[]>();

      safeRecords.forEach((r) => {
        const id = getUniqueBeneficiaryId(r);
        if (!id) return;
        const list = beneficiaryMap.get(id) || [];
        list.push(r);
        beneficiaryMap.set(id, list);
      });

      const buckets: BookingAttemptBucket[] = [
        {
          id: "1st_attempt",
          name: "1st Call Attempt",
          shortLabel: "1st Attempt",
          attemptNumber: 1,
          count: 0,
          percentage: 0,
          cumulativeCount: 0,
          cumulativePercentage: 0,
          color: BUCKET_COLORS[0],
        },
        {
          id: "2nd_attempt",
          name: "2nd Call Attempt",
          shortLabel: "2nd Attempt",
          attemptNumber: 2,
          count: 0,
          percentage: 0,
          cumulativeCount: 0,
          cumulativePercentage: 0,
          color: BUCKET_COLORS[1],
        },
        {
          id: "3rd_attempt",
          name: "3rd Call Attempt",
          shortLabel: "3rd Attempt",
          attemptNumber: 3,
          count: 0,
          percentage: 0,
          cumulativeCount: 0,
          cumulativePercentage: 0,
          color: BUCKET_COLORS[2],
        },
        {
          id: "4th_plus_attempt",
          name: "4+ Call Attempts",
          shortLabel: "4+ Attempts",
          attemptNumber: 4,
          count: 0,
          percentage: 0,
          cumulativeCount: 0,
          cumulativePercentage: 0,
          color: BUCKET_COLORS[3],
        },
      ];

      let totalBooked = 0;
      let totalAttemptsForBookings = 0;

      beneficiaryMap.forEach((callRecords) => {
        // Find the first attempt index that secured a confirmed booking
        const bookedIndex = callRecords.findIndex((rec) => isConfirmedBookingRecord(rec));

        if (bookedIndex !== -1) {
          totalBooked += 1;
          const attemptNumber = bookedIndex + 1;
          totalAttemptsForBookings += attemptNumber;

          if (attemptNumber === 1) {
            buckets[0].count += 1;
          } else if (attemptNumber === 2) {
            buckets[1].count += 1;
          } else if (attemptNumber === 3) {
            buckets[2].count += 1;
          } else {
            buckets[3].count += 1;
          }
        }
      });

      // Calculate percentage share dividing the 100% total bookings among the 4 buckets
      let runningCount = 0;
      buckets.forEach((b) => {
        b.percentage =
          totalBooked > 0 ? parseFloat(((b.count / totalBooked) * 100).toFixed(1)) : 0;
        runningCount += b.count;
        b.cumulativeCount = runningCount;
        b.cumulativePercentage =
          totalBooked > 0 ? parseFloat(((runningCount / totalBooked) * 100).toFixed(1)) : 0;
      });

      const multiCount = buckets[1].count + buckets[2].count + buckets[3].count;
      const multiPct =
        totalBooked > 0 ? parseFloat(((multiCount / totalBooked) * 100).toFixed(1)) : 0;
      const firstPct = buckets[0].percentage;
      const avgAttempts =
        totalBooked > 0 ? (totalAttemptsForBookings / totalBooked).toFixed(1) : "0.0";

      const topBucket = [...buckets].sort((a, b) => b.count - a.count)[0];

      return {
        bucketData: buckets,
        totalBookedIPs: totalBooked,
        firstAttemptPct: firstPct,
        multiAttemptPct: multiPct,
        multiAttemptCount: multiCount,
        avgAttemptsToBook: avgAttempts,
        bestBucket: topBucket,
      };
    }, [records]);

    const title = customTitle || "Call Re-attempt Distribution";
    const subtitle = customSubtitle || "";

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between space-y-4 min-h-[480px]">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-[#065fd4] dark:text-indigo-400">
                <Repeat className="w-4 h-4" />
              </span>
              <span>{title}</span>
            </h3>
            {subtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono font-bold self-start sm:self-auto flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 shadow-2xs">
              {totalBookedIPs.toLocaleString("en-IN")} Total Bookings (100%)
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs">
              Avg: {avgAttemptsToBook}x Calls / Lead
            </span>
            {headerAction}
          </div>
        </div>

        {/* 4 KPI Metric Boxes: Divided Strictly As Per Attempt */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          {bucketData.map((b, idx) => {
            const bgGradients = [
              "bg-blue-50/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/60",
              "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60",
              "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60",
              "bg-purple-50/70 dark:bg-purple-950/20 border-purple-200 dark:border-purple-900/60",
            ];
            const iconBgs = [
              "bg-blue-100 dark:bg-blue-950/80 text-[#065fd4] dark:text-blue-400",
              "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400",
              "bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400",
              "bg-purple-100 dark:bg-purple-950/80 text-purple-600 dark:text-purple-400",
            ];
            const badgeBgs = [
              "bg-blue-100/90 dark:bg-blue-900/60 text-[#065fd4] dark:text-blue-300 border-blue-200 dark:border-blue-800",
              "bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
              "bg-amber-100/90 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
              "bg-purple-100/90 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800",
            ];
            const textColors = [
              "text-[#065fd4] dark:text-blue-400",
              "text-emerald-600 dark:text-emerald-400",
              "text-amber-600 dark:text-amber-400",
              "text-purple-600 dark:text-purple-400",
            ];
            const Icons = [Zap, Repeat, TrendingUp, PhoneForwarded];
            const Icon = Icons[idx] || Repeat;

            return (
              <div
                key={b.id}
                className={`p-2.5 sm:p-3 rounded-2xl border flex flex-col justify-between space-y-1.5 transition-all shadow-2xs ${bgGradients[idx % 4]}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${iconBgs[idx % 4]}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${badgeBgs[idx % 4]}`}>
                    {b.percentage}%
                  </span>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                    {b.name}
                  </div>
                  <div className={`text-base sm:text-lg font-extrabold font-mono tracking-tight ${textColors[idx % 4]}`}>
                    {b.count.toLocaleString("en-IN")}{" "}
                    <span className="text-[10px] font-normal text-slate-400">
                      Booked
                    </span>
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 font-mono truncate">
                    Cumul: {b.cumulativeCount} ({b.cumulativePercentage}%)
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 4-Bar Chart: 1st, 2nd, 3rd, 4+ Attempts */}
        <div className="h-64 sm:h-72 w-full pt-1">
          {bucketData.length > 0 && totalBookedIPs > 0 ? (
            <ResponsiveContainer width="100%" height="100%" debounce={80}>
              <BarChart
                data={bucketData}
                margin={{ top: 25, right: 20, left: -10, bottom: 20 }}
                style={{ outline: "none" }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#94a3b8"
                  opacity={0.15}
                />
                <XAxis
                  dataKey="shortLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 700 }}
                  dy={6}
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
                <Bar
                  dataKey="count"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={52}
                  isAnimationActive={true}
                  animationDuration={1000}
                  onMouseEnter={(_, idx) => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {bucketData.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={entry.color}
                      opacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.6}
                      style={{ transition: "opacity 0.2s ease" }}
                    />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    content={({ x, y, width, index }: any) => {
                      const entry = bucketData[index];
                      if (!entry) return null;
                      return (
                        <text
                          x={Number(x) + Number(width) / 2}
                          y={Number(y) - 8}
                          textAnchor="middle"
                          className="font-mono font-bold text-[11px] fill-slate-700 dark:fill-slate-200"
                        >
                          {entry.percentage}% ({entry.count.toLocaleString("en-IN")})
                        </text>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-1">
              <HelpCircle className="w-8 h-8 text-slate-300" />
              <p className="text-xs font-mono">No confirmed booking records available</p>
            </div>
          )}
        </div>

        {/* Bottom Callout Banner */}
        {bestBucket && bestBucket.count > 0 ? (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200 dark:border-blue-800/80 text-blue-900 dark:text-blue-200 text-xs shadow-2xs">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <Award className="w-4 h-4 text-[#065fd4] dark:text-indigo-400 shrink-0" />
                <span className="truncate">
                  <strong className="font-extrabold text-[#065fd4] dark:text-indigo-300">
                    {bestBucket.name}
                  </strong>{" "}
                  delivers the highest share with{" "}
                  <strong className="font-mono">{bestBucket.percentage}%</strong> of total bookings.
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-indigo-400 hidden sm:inline-block shrink-0 ml-2">
                {bestBucket.count.toLocaleString("en-IN")}/{totalBookedIPs.toLocaleString("en-IN")} Booked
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

CallReattemptsBar.displayName = "CallReattemptsBar";
