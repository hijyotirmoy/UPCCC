"use client";

import React, { useMemo, useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Activity, HelpCircle } from "lucide-react";

interface PreviousCheckupPieProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Not Availed": "#0f172a", // Black (for this chart only)
  "No": "#0f172a", // Black
  "Others": "#f59e0b", // Amber
  "Sugar": "#ef4444", // Red (Single distinct red)
  "Blood Pressure": "#f97316", // Bright Orange
  "Joint Pain/Back Pain": "#8b5cf6", // Purple
  "Chest Pain": "#4f46e5", // Deep Indigo
  "Cough": "#06b6d4", // Cyan / Sky Blue
  "Maternal/Pregnancy": "#ec4899", // Pink
};

// Search across column keywords
function getRawColumnText(r: BeneficiaryRecord, keywords: string[]): string {
  if (!r.rawRow) return "";
  for (const [key, val] of Object.entries(r.rawRow)) {
    const cleanKey = key.trim().toLowerCase();
    if (keywords.every((kw) => cleanKey.includes(kw))) {
      const str = String(val || "").trim();
      return str;
    }
  }
  return "";
}

const previousCheckupCache = new WeakMap<BeneficiaryRecord, string | null>();

// Parse diagnosis according to:
// 1. "Have you diagnosed with any health condition in Past?"
//    - "No" -> "Not Availed"
//    - "Yes" -> Map to condition in "Could you tell me what condition you were diagnosed with?"
//      (Blood Pressure, Sugar, Chest Pain, Cough, Joint Pain/Back Pain, Maternal/Pregnancy, Others)
// (WeakMap cached)
export function parsePreviousCheckupRecord(r: BeneficiaryRecord): string | null {
  if (!r) return null;
  const cached = previousCheckupCache.get(r);
  if (cached !== undefined) return cached;

  const res = computePreviousCheckupRecord(r);
  previousCheckupCache.set(r, res);
  return res;
}

function computePreviousCheckupRecord(r: BeneficiaryRecord): string | null {
  // Column 1: Have you diagnosed with any health condition in Past?
  const qDiagnosed = (
    getRawColumnText(r, ["diagnosed", "health condition", "past"]) ||
    getRawColumnText(r, ["diagnosed", "health condition"]) ||
    getRawColumnText(r, ["diagnosed", "past"]) ||
    getRawColumnText(r, ["diagnosed with any"]) ||
    getRawColumnText(r, ["health condition in past"])
  ).trim().toLowerCase();

  // Exclude empty, NA, -, etc.
  if (
    !qDiagnosed ||
    qDiagnosed === "na" ||
    qDiagnosed === "n/a" ||
    qDiagnosed === "-" ||
    qDiagnosed === "null" ||
    qDiagnosed === "nil" ||
    qDiagnosed === "undefined"
  ) {
    return null;
  }

  // If answered NO -> Not Availed
  if (
    qDiagnosed === "no" ||
    qDiagnosed === "n" ||
    qDiagnosed === "no condition" ||
    qDiagnosed === "none" ||
    qDiagnosed === "not availed" ||
    qDiagnosed === "healthy" ||
    qDiagnosed === "fit" ||
    qDiagnosed === "fine" ||
    qDiagnosed.startsWith("no ") ||
    qDiagnosed.includes("no problem") ||
    qDiagnosed.includes("no disease") ||
    (!qDiagnosed.includes("yes") && qDiagnosed.startsWith("n"))
  ) {
    return "Not Availed";
  }

  // If answered YES -> Extract specific disease from next column
  const isYes =
    qDiagnosed.includes("yes") ||
    qDiagnosed === "y" ||
    qDiagnosed === "true" ||
    qDiagnosed.includes("diagnosed") ||
    qDiagnosed.includes("having");

  if (!isYes) {
    // If not explicitly yes and not no, return null
    return null;
  }

  // Column 2: Could you tell me what condition you were diagnosed with?
  const qCondition = (
    getRawColumnText(r, ["condition you were diagnosed"]) ||
    getRawColumnText(r, ["what condition"]) ||
    getRawColumnText(r, ["condition", "diagnosed"]) ||
    getRawColumnText(r, ["condition diagnosed"]) ||
    getRawColumnText(r, ["diagnosed condition"])
  ).trim();

  // Column 3: Please describe if Others
  const qOthers = (
    getRawColumnText(r, ["describe", "others"]) ||
    getRawColumnText(r, ["describe"]) ||
    getRawColumnText(r, ["if others"])
  ).trim();

  const combined = `${qCondition} ${qOthers}`.toLowerCase();

  // Condition mapping to the 7 canonical disease buckets:
  if (
    combined.includes("pressure") ||
    combined.includes("bp") ||
    combined.includes("hyper") ||
    combined.includes("hypertension") ||
    combined.includes("high bp")
  ) {
    return "Blood Pressure";
  }

  if (
    combined.includes("sugar") ||
    combined.includes("diabet") ||
    combined.includes("diabetes") ||
    combined.includes("glucose")
  ) {
    return "Sugar";
  }

  if (
    combined.includes("chest pain") ||
    combined.includes("chest") ||
    combined.includes("heart") ||
    combined.includes("cardiac") ||
    combined.includes("angina")
  ) {
    return "Chest Pain";
  }

  if (
    combined.includes("cough") ||
    combined.includes("cold") ||
    combined.includes("asthma") ||
    combined.includes("tuberculosis") ||
    combined.includes("tb") ||
    combined.includes("fever") ||
    combined.includes("respiratory")
  ) {
    return "Cough";
  }

  if (
    combined.includes("joint") ||
    combined.includes("back") ||
    combined.includes("pain") ||
    combined.includes("bone") ||
    combined.includes("knee") ||
    combined.includes("arthritis") ||
    combined.includes("spine") ||
    combined.includes("leg pain")
  ) {
    return "Joint Pain/Back Pain";
  }

  if (
    combined.includes("maternal") ||
    combined.includes("pregnancy") ||
    combined.includes("pregnant") ||
    combined.includes("delivery") ||
    combined.includes("gynae") ||
    combined.includes("baby")
  ) {
    return "Maternal/Pregnancy";
  }

  // Answered Yes but either "Others" or unspecified condition
  return "Others";
}

export const PreviousCheckupPie: React.FC<PreviousCheckupPieProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const displayTitle = customTitle || "Previously Availed Health Check-up and Diagnosis";
  const displaySubtitle = customSubtitle || "";

  const { chartData, totalEvents, notAvailedCount, availedCount } = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    const counts: Record<string, number> = {};
    let total = 0;
    let notAvailed = 0;
    let availed = 0;

    safeRecords.forEach((r) => {
      const category = parsePreviousCheckupRecord(r);
      if (category) {
        counts[category] = (counts[category] || 0) + 1;
        total += 1;
        if (category === "Not Availed") {
          notAvailed += 1;
        } else {
          availed += 1;
        }
      }
    });

    const data = Object.entries(counts)
      .filter(([_, val]) => val > 0)
      .map(([name, value]) => ({
        name,
        value,
        percentage: total > 0 ? ((value / total) * 100).toFixed(1) : "0",
        color: CATEGORY_COLORS[name] || "#f59e0b",
      }))
      .sort((a, b) => {
        // Keep Not Availed first if present, then sort by count descending
        if (a.name === "Not Availed") return -1;
        if (b.name === "Not Availed") return 1;
        return b.value - a.value;
      });

    return { chartData: data, totalEvents: total, notAvailedCount: notAvailed, availedCount: availed };
  }, [records]);

  const activeItem = hoveredIndex !== null ? chartData[hoveredIndex] : null;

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
              <span>Recorded Cases:</span>
              <strong className="text-slate-900 dark:text-white font-bold">{item.value}</strong>
            </div>
            <div className="flex justify-between gap-3 text-slate-600 dark:text-slate-300">
              <span>Share of Responses:</span>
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
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{displayTitle}</span>
          </h3>
          {displaySubtitle ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {displaySubtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 text-xs font-mono font-bold shrink-0">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 shrink-0">
            {totalEvents} Responses
          </span>
          {headerAction}
        </div>
      </div>

      {/* Big Centered Pie / Doughnut Chart */}
      <div className="h-60 sm:h-64 w-full relative flex items-center justify-center my-1">
        {totalEvents > 0 ? (
          <>
            <ResponsiveContainer width="100%" height="100%" debounce={80}>
              <PieChart style={{ outline: "none" }}>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={95}
                  paddingAngle={3}
                  dataKey="value"
                  isAnimationActive={true}
                  animationDuration={1000}
                  animationEasing="ease-out"
                  style={{ outline: "none" }}
                  onMouseEnter={(_, index) => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  {chartData.map((entry, index) => (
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
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider truncate max-w-[120px] mt-0.5">
                    {activeItem.name}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center animate-in fade-in duration-150">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono">
                    {totalEvents}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Responses
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-10 text-slate-400 space-y-1">
            <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-mono">No valid health condition responses found</p>
          </div>
        )}
      </div>

      {/* Pill-Sized Horizontal Badges at Bottom */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        {chartData.map((item, idx) => (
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

        {chartData.length === 0 && (
          <div className="text-center py-2 text-slate-400 text-xs font-mono">
            No health condition records found.
          </div>
        )}
      </div>
    </GlassCard>
  );
});
