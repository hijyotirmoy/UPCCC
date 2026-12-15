"use client";

import React, { useMemo } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Hospital, HelpCircle } from "lucide-react";

interface PastVisitReasonPieProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

const VISIT_REASON_COLORS: Record<string, string> = {
  "Medical / Health": "#3b82f6", // Blue
  "Referral service": "#10b981", // Emerald Green
  "Cash benefit": "#f59e0b", // Amber
  "Administrative": "#8b5cf6", // Purple
};

const pastVisitReasonCache = new WeakMap<BeneficiaryRecord, string>();

// Search across the Excel row for the exact column: "In the past year, what was the reason for your visit to an ESIC hospital?" (WeakMap cached)
function extractPastVisitReason(r: BeneficiaryRecord): string {
  if (!r) return "";
  const cached = pastVisitReasonCache.get(r);
  if (cached !== undefined) return cached;

  let res = "";
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");
      if (
        cleanKey.includes("in the past year, what was the reason for your visit to an esic hospital") ||
        cleanKey.includes("reason for your visit to an esic hospital in the past year") ||
        cleanKey.includes("what was the reason for your visit to an esic hospital") ||
        cleanKey.includes("reason for your visit to an esic") ||
        cleanKey.includes("visit to an esic hospital in the past year") ||
        cleanKey.includes("reason for your visit") ||
        cleanKey.includes("reason for visit") ||
        (cleanKey.includes("visit") && cleanKey.includes("esic") && cleanKey.includes("reason")) ||
        (cleanKey.includes("visit") && cleanKey.includes("past year"))
      ) {
        const str = String(val || "").trim();
        const s = str.toLowerCase();
        // Strictly exclude No, NA, N/A, None, Nil, -
        if (
          str &&
          str !== "-" &&
          s !== "na" &&
          s !== "n/a" &&
          s !== "no" &&
          s !== "nil" &&
          s !== "none" &&
          s !== "null" &&
          s !== "0" &&
          s !== "false" &&
          s !== "undefined"
        ) {
          res = str;
          break;
        }
      }
    }
  }

  pastVisitReasonCache.set(r, res);
  return res;
}

function normalizeVisitReason(raw: string): string {
  const s = raw.trim().toLowerCase();

  // 1. Referral service
  if (
    s.includes("referral") ||
    s.includes("refer") ||
    s.includes("referred") ||
    s.includes("higher center") ||
    s.includes("super specialty") ||
    s.includes("tie-up") ||
    s.includes("specialist hospital")
  ) {
    return "Referral service";
  }

  // 2. Cash benefit
  if (
    s.includes("cash") ||
    s.includes("benefit") ||
    s.includes("claim") ||
    s.includes("maternity") ||
    s.includes("sickness benefit") ||
    s.includes("reimbursement") ||
    s.includes("money") ||
    s.includes("compensation") ||
    s.includes("allowance")
  ) {
    return "Cash benefit";
  }

  // 3. Administrative
  if (
    s.includes("admin") ||
    s.includes("administrative") ||
    s.includes("card") ||
    s.includes("pehchan") ||
    s.includes("document") ||
    s.includes("update") ||
    s.includes("passbook") ||
    s.includes("registration") ||
    s.includes("office work") ||
    s.includes("form")
  ) {
    return "Administrative";
  }

  // 4. Medical / Health (Default for medical, doctor, treatment, medicines, checkup, etc.)
  return "Medical / Health";
}

export const PastVisitReasonPie: React.FC<PastVisitReasonPieProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);

  const displayTitle = customTitle || "What was the reason for your visit to an ESIC hospital in the past year?";
  const displaySubtitle = customSubtitle || "";

  const { chartData, totalResponses } = useMemo(() => {
    const counts: Record<string, number> = {
      "Medical / Health": 0,
      "Referral service": 0,
      "Cash benefit": 0,
      "Administrative": 0,
    };
    let total = 0;

    records.forEach((r) => {
      const raw = extractPastVisitReason(r);
      if (raw) {
        const category = normalizeVisitReason(raw);
        counts[category] = (counts[category] || 0) + 1;
        total++;
      }
    });

    const data = Object.entries(counts)
      .filter(([_, val]) => val > 0)
      .map(([name, value]) => ({
        name,
        value,
        percentage: total > 0 ? ((value / total) * 100).toFixed(1) : "0",
        color: VISIT_REASON_COLORS[name] || "#3b82f6",
      }))
      .sort((a, b) => b.value - a.value);

    return { chartData: data, totalResponses: total };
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
              <span>Percentage:</span>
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
            <Hospital className="w-4 h-4 text-purple-600 dark:text-purple-400" />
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
            {totalResponses} Responses
          </span>
          {headerAction}
        </div>
      </div>

      {/* Big Centered Pie / Doughnut Chart */}
      <div className="h-60 sm:h-64 w-full relative flex items-center justify-center my-1">
        {totalResponses > 0 ? (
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
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider truncate max-w-[110px] mt-0.5">
                    {activeItem.name}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center animate-in fade-in duration-150">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono">
                    {totalResponses}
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
            <p className="text-xs font-mono">No past visit reasons recorded</p>
          </div>
        )}
      </div>

      {/* Pill-Sized Horizontal Badges Arranged in 2-3 Lines at Bottom */}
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
            No past hospital visit rows in current database.
          </div>
        )}
      </div>
    </GlassCard>
  );
});
