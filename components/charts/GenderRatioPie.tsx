"use client";

import React, { useMemo, useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Users2, HelpCircle } from "lucide-react";

interface GenderRatioPieProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

const GENDER_COLORS: Record<string, string> = {
  "IP (Insured Person)": "#065fd4", // Royal Blue
  "IW (Insured Woman)": "#ec4899", // Pink / Rose
};

const strictGenderCache = new WeakMap<BeneficiaryRecord, "IP" | "IW" | null>();

// Helper to strictly extract gender (Male -> IP, Female -> IW) and ignore NA/blanks (WeakMap cached)
export function getStrictGenderResponse(r: BeneficiaryRecord): "IP" | "IW" | null {
  if (!r) return null;
  const cached = strictGenderCache.get(r);
  if (cached !== undefined) return cached;

  let rawText = "";

  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("ip/iw") ||
        cleanKey.includes("ip / iw") ||
        cleanKey.includes("ip_iw") ||
        cleanKey.includes("beneficiary type") ||
        cleanKey.includes("ip type") ||
        cleanKey === "type" ||
        cleanKey === "gender" ||
        cleanKey === "sex" ||
        cleanKey.includes("relation")
      ) {
        const str = String(val || "").trim();
        if (str) {
          rawText = str;
          break;
        }
      }
    }

    if (!rawText) {
      for (const [key, val] of Object.entries(r.rawRow)) {
        const cleanKey = key.trim().toLowerCase();
        if (cleanKey === "gender" || cleanKey === "sex" || cleanKey === "ip/iw") {
          const str = String(val || "").trim();
          if (str) {
            rawText = str;
            break;
          }
        }
      }
    }
  }

  if (!rawText && r.gender) {
    rawText = r.gender;
  }

  const s = rawText.trim().toLowerCase();

  // Exclude empty, NA, N/A, -, null, undefined, nil, none
  if (
    !s ||
    s === "-" ||
    s === "na" ||
    s === "n/a" ||
    s === "null" ||
    s === "nil" ||
    s === "none" ||
    s === "undefined" ||
    s === "0"
  ) {
    strictGenderCache.set(r, null);
    return null;
  }

  let res: "IP" | "IW" | null = null;
  // Female / IW / Insured Woman
  if (
    s === "female" ||
    s === "f" ||
    s === "iw" ||
    s.includes("female") ||
    s.includes("insured woman") ||
    s.includes("woman") ||
    s.includes("wife") ||
    s.includes("daughter") ||
    s.includes("mother")
  ) {
    res = "IW";
  } else if (
    s === "male" ||
    s === "m" ||
    s === "ip" ||
    s.includes("male") ||
    s.includes("insured person") ||
    s.includes("man") ||
    s.includes("husband") ||
    s.includes("son") ||
    s.includes("father")
  ) {
    res = "IP";
  }

  strictGenderCache.set(r, res);
  return res;
}

export const GenderRatioPie: React.FC<GenderRatioPieProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const displayTitle = customTitle || "Gender Ratio (IP vs IW)";
  const displaySubtitle = customSubtitle || "";

  const { chartData, totalCount } = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    let ip = 0;
    let iw = 0;

    safeRecords.forEach((r) => {
      const g = getStrictGenderResponse(r);
      if (g === "IW") iw++;
      else if (g === "IP") ip++;
    });

    const total = ip + iw; // Count only Male + Female valid responses
    const ipPercentage = total > 0 ? ((ip / total) * 100).toFixed(1) : "0";
    const iwPercentage = total > 0 ? ((iw / total) * 100).toFixed(1) : "0";

    const data = [
      {
        name: "IP (Insured Person)",
        value: ip,
        percentage: ipPercentage,
        color: GENDER_COLORS["IP (Insured Person)"],
      },
      {
        name: "IW (Insured Woman)",
        value: iw,
        percentage: iwPercentage,
        color: GENDER_COLORS["IW (Insured Woman)"],
      },
    ].filter((d) => d.value > 0);

    return {
      chartData: data,
      totalCount: total,
    };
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
              <span>Beneficiaries:</span>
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
            <Users2 className="w-4 h-4 text-amber-500" />
            <span>{displayTitle}</span>
          </h3>
          {displaySubtitle ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {displaySubtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
            {totalCount} Responses
          </span>
          {headerAction}
        </div>
      </div>

      {/* Big Centered Pie / Doughnut Chart */}
      <div className="h-60 sm:h-64 w-full relative flex items-center justify-center my-1">
        {totalCount > 0 ? (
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
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 font-mono mt-0.5">
                    {activeItem.percentage}%
                  </span>
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider truncate max-w-[120px] mt-0.5">
                    {activeItem.name}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center animate-in fade-in duration-150">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono">
                    {totalCount}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Beneficiaries
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-10 text-slate-400 space-y-1">
            <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-mono">No gender responses recorded</p>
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
            No gender data available.
          </div>
        )}
      </div>
    </GlassCard>
  );
});
