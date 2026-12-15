"use client";

import React, { useMemo } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { CANONICAL_REASONS, normalizeReasonForNotAvailing } from "@/lib/dataNormalizer";
import { ShieldAlert, HelpCircle } from "lucide-react";

interface ReasonsDoughnutProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

export const REASON_COLORS: Record<string, string> = {
  [CANONICAL_REASONS.LEAVE_WORK]: "#f59e0b", // Amber / Orange (Cannot get leave)
  [CANONICAL_REASONS.OTHER]: "#64748b", // Slate Gray (Other)
  [CANONICAL_REASONS.DISTANCE]: "#3b82f6", // Royal Blue (Long Distance)
  [CANONICAL_REASONS.HEALTH_IMPROVED]: "#10b981", // Emerald Green (Feeling healthy / No need)
  [CANONICAL_REASONS.OUT_OF_STATION]: "#8b5cf6", // Purple (Out of station / Migration)
  [CANONICAL_REASONS.TRANSPORTATION]: "#06b6d4", // Cyan (Lack of transportation)
};

const rawReasonCache = new WeakMap<BeneficiaryRecord, string>();

// Helper to extract raw reason string directly from Excel column headers (WeakMap cached)
export function extractRawReasonText(r: BeneficiaryRecord): string {
  if (!r) return "";
  const cached = rawReasonCache.get(r);
  if (cached !== undefined) return cached;

  let res = "";
  if (r.rawRow && typeof r.rawRow === "object") {
    let matchedColumnFound = false;

    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");

      // Strictly skip any past visit / dispensary / hospital / sub-category / agent columns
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
        if (str) {
          res = str;
          break;
        }
      }
    }

    if (!res && !matchedColumnFound) {
      res = r.reasonForNotAvailing ? String(r.reasonForNotAvailing).trim() : "";
    }
  } else {
    res = r.reasonForNotAvailing ? String(r.reasonForNotAvailing).trim() : "";
  }

  rawReasonCache.set(r, res);
  return res;
}

export const ReasonsDoughnut: React.FC<ReasonsDoughnutProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);

  const displayTitle = customTitle || "Reasons for Not Availing Check-up";
  const displaySubtitle = customSubtitle || "";

  const chartData = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    const counts: Record<string, number> = {};
    let totalNonAvailing = 0;

    safeRecords.forEach((r) => {
      const rawText = extractRawReasonText(r);
      const category = normalizeReasonForNotAvailing(rawText);

      // Exclude "No", "NA", "N/A", "-", and empty availing cases
      if (category && category !== CANONICAL_REASONS.NONE) {
        counts[category] = (counts[category] || 0) + 1;
        totalNonAvailing++;
      }
    });

    const data = Object.entries(counts)
      .map(([name, value]) => ({
        name,
        value,
        percentage: totalNonAvailing > 0 ? ((value / totalNonAvailing) * 100).toFixed(1) : "0",
        color: REASON_COLORS[name] || "#64748b",
      }))
      .sort((a, b) => b.value - a.value);

    return { data, totalNonAvailing };
  }, [records]);

  const activeItem = hoveredIndex !== null ? chartData.data[hoveredIndex] : null;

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
          className="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 p-2.5 sm:p-3 rounded-xl shadow-2xl text-xs z-50 pointer-events-none transition-transform duration-75 whitespace-nowrap min-w-[150px]"
        >
          <p className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5 text-xs">
            <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: item.color }} />
            <span className="truncate max-w-[140px]">{item.name}</span>
          </p>
          <div className="space-y-0.5 font-mono text-[11px]">
            <div className="flex justify-between gap-3 text-slate-600 dark:text-slate-300">
              <span>Count:</span>
              <strong className="text-slate-900 dark:text-white font-bold">{item.value}</strong>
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

  return (
    <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between min-h-[480px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>{displayTitle}</span>
          </h3>
          {displaySubtitle ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {displaySubtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
            {chartData.totalNonAvailing} Responses
          </span>
          {headerAction}
        </div>
      </div>

      {/* Big Centered Pie / Doughnut Chart */}
      <div className="h-60 sm:h-72 w-full relative flex items-center justify-center my-1">
        {chartData.totalNonAvailing > 0 ? (
          <>
            <ResponsiveContainer width="100%" height="100%" debounce={80}>
              <PieChart style={{ outline: "none" }}>
                <Pie
                  data={chartData.data}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={98}
                  paddingAngle={3}
                  dataKey="value"
                  isAnimationActive={true}
                  animationDuration={1000}
                  animationEasing="ease-out"
                  style={{ outline: "none" }}
                  onMouseEnter={(_, index) => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  {chartData.data.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      stroke="#ffffff"
                      strokeWidth={2}
                      style={{ outline: "none" }}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={<CustomTooltip />}
                  offset={0}
                  allowEscapeViewBox={{ x: true, y: true }}
                  wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none transition-all duration-150">
              {activeItem ? (
                <div className="flex flex-col items-center justify-center text-center animate-in fade-in zoom-in-95 duration-150 px-2">
                  <span className="text-2xl sm:text-3xl font-black font-mono leading-none" style={{ color: activeItem.color }}>
                    {activeItem.value}
                  </span>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                    {activeItem.percentage}%
                  </span>
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider truncate max-w-[110px] mt-0.5">
                    {activeItem.name}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center animate-in fade-in duration-150">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono">
                    {chartData.totalNonAvailing}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Reasons
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-10 text-slate-400 space-y-1">
            <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-mono">No reason responses in database</p>
          </div>
        )}
      </div>

      {/* Pill-Sized Horizontal Badges Arranged in 2-3 Lines at Bottom */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        {chartData.data.map((item, idx) => (
          <div
            key={idx}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 transition-all text-[11px] sm:text-xs shadow-2xs"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
              style={{ backgroundColor: item.color }}
            />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {item.name}
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px]">
              {item.value}
            </span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-[10px] sm:text-[11px]">
              {item.percentage}%
            </span>
          </div>
        ))}

        {chartData.data.length === 0 && (
          <div className="text-center py-2 text-slate-400 text-xs font-mono">
            All beneficiaries answered NA / Confirmed check-up.
          </div>
        )}
      </div>
    </GlassCard>
  );
});
