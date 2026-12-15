"use client";

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import {
  IndianRupee,
  Users,
  Wallet,
  HelpCircle,
} from "lucide-react";

interface AnnualHealthcareExpensesProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

const expenseAmountCache = new WeakMap<BeneficiaryRecord, number>();

// Extract numeric expense from the specific question column (WeakMap cached)
export function extractExpenseAmount(r: BeneficiaryRecord): number {
  if (!r) return 0;
  const cached = expenseAmountCache.get(r);
  if (cached !== undefined) return cached;

  let res = 0;
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");
      if (
        cleanKey.includes("how much did you spend on healthcare") ||
        cleanKey.includes("spend on healthcare") ||
        cleanKey.includes("spend on healthcare (consultations") ||
        cleanKey.includes("healthcare (consultations, medicines, tests, hospitalization)") ||
        cleanKey.includes("spend on healthcare in last year") ||
        cleanKey.includes("healthcare expenses") ||
        (cleanKey.includes("spend") && cleanKey.includes("healthcare")) ||
        (cleanKey.includes("spend") && cleanKey.includes("last year"))
      ) {
        const str = String(val || "").trim();
        if (
          str &&
          str !== "-" &&
          str.toLowerCase() !== "na" &&
          str.toLowerCase() !== "n/a" &&
          str.toLowerCase() !== "nil" &&
          str.toLowerCase() !== "none" &&
          str.toLowerCase() !== "no"
        ) {
          // Extract all numeric digits
          const numMatches = str.match(/\d+(?:,\d+)*(?:\.\d+)?/g);
          if (numMatches && numMatches.length > 0) {
            const parsed = parseFloat(numMatches[0].replace(/,/g, ""));
            if (!isNaN(parsed) && parsed > 0) {
              res = parsed;
              break;
            }
          }
        }
      }
    }
  }

  expenseAmountCache.set(r, res);
  return res;
}

const BRACKET_COLORS = [
  "#3b82f6", // Blue: ₹1 – ₹2,500
  "#06b6d4", // Cyan: ₹2,501 – ₹10,000
  "#10b981", // Emerald: ₹10,001 – ₹25,000
  "#f59e0b", // Amber: ₹25,001 – ₹50,000
  "#f97316", // Orange: ₹50,001 – ₹1,00,000
  "#ef4444", // Red: > ₹1,00,000
];

export const AnnualHealthcareExpenses: React.FC<AnnualHealthcareExpensesProps> = React.memo(({
  records,
  customTitle,
  customSubtitle,
  headerAction,
}) => {
  const displayTitle = customTitle || "Annual Healthcare Expenses";
  const displaySubtitle = customSubtitle || "";

  // Compute stats and distribution for all records with expenses > 0
  const {
    averageExpense,
    totalValidCount,
    totalSpend,
    distributionData,
  } = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
    const validExpenses: number[] = [];

    safeRecords.forEach((r) => {
      const amount = extractExpenseAmount(r);
      if (amount > 0) {
        validExpenses.push(amount);
      }
    });

    const count = validExpenses.length;
    const spendSum = validExpenses.reduce((sum, v) => sum + v, 0);
    const average = count > 0 ? Math.round(spendSum / count) : 0;

    // Categorize into updated 6 brackets
    const brackets = [
      { key: "b1", name: "₹1 – ₹2,500", min: 1, max: 2500, count: 0, color: BRACKET_COLORS[0] },
      { key: "b2", name: "₹2,501 – ₹10,000", min: 2501, max: 10000, count: 0, color: BRACKET_COLORS[1] },
      { key: "b3", name: "₹10,001 – ₹25,000", min: 10001, max: 25000, count: 0, color: BRACKET_COLORS[2] },
      { key: "b4", name: "₹25,001 – ₹50,000", min: 25001, max: 50000, count: 0, color: BRACKET_COLORS[3] },
      { key: "b5", name: "₹50,001 – ₹1,00,000", min: 50001, max: 100000, count: 0, color: BRACKET_COLORS[4] },
      { key: "b6", name: "> ₹1,00,000", min: 100001, max: Infinity, count: 0, color: BRACKET_COLORS[5] },
    ];

    validExpenses.forEach((amt) => {
      const b = brackets.find((br) => amt >= br.min && amt <= br.max);
      if (b) b.count += 1;
    });

    const distributionData = brackets.map((b) => ({
      name: b.name,
      beneficiaries: b.count,
      percentage: count > 0 ? ((b.count / count) * 100).toFixed(1) : "0",
      color: b.color,
    }));

    return {
      averageExpense: average,
      totalValidCount: count,
      totalSpend: spendSum,
      distributionData,
    };
  }, [records]);

  // Custom Chart Tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white text-xs p-2.5 rounded-xl shadow-xl border border-slate-700 space-y-1">
          <p className="font-bold text-emerald-400">{data.name}</p>
          <p className="font-mono">
            Beneficiaries: <span className="font-bold">{data.beneficiaries}</span> ({data.percentage}%)
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between min-h-[480px] max-h-[480px] relative overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 sm:p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <IndianRupee className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{displayTitle}</span>
            </h3>
            {displaySubtitle ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {displaySubtitle}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
            {totalValidCount} Responses (&gt; ₹0)
          </span>
          {headerAction}
        </div>
      </div>

      {/* Distribution Bar Chart */}
      <div className="flex-1 min-h-[190px] w-full pt-2">
        {totalValidCount > 0 ? (
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={distributionData}
              margin={{
                top: 10,
                right: 10,
                left: typeof window !== "undefined" && window.innerWidth < 640 ? -26 : -15,
                bottom: 25,
              }}
            >
              <XAxis
                dataKey="name"
                tick={{ fontSize: 9, fill: "#64748b" }}
                interval={0}
                angle={-15}
                textAnchor="end"
                tickLine={false}
                axisLine={{ stroke: "#cbd5e1" }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "#cbd5e1" }}
              />
              <Tooltip content={<CustomTooltip />} cursor={false} />
              <Bar
                dataKey="beneficiaries"
                radius={[6, 6, 0, 0]}
                isAnimationActive={true}
                animationDuration={1000}
                animationEasing="ease-out"
              >
                {distributionData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="text-center py-12 text-slate-400 space-y-1">
            <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-mono">No healthcare expenses &gt; ₹0 recorded</p>
          </div>
        )}
      </div>

      {/* Bottom 2 KPI Badges */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
        <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
              Average Expense / Year
            </p>
            <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
              ₹{averageExpense.toLocaleString("en-IN")}
            </p>
          </div>
          <Wallet className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500/50 shrink-0" />
        </div>

        <div className="p-2 sm:p-2.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 flex items-center justify-between">
          <div>
            <p className="text-[10px] sm:text-[11px] font-semibold text-blue-800 dark:text-blue-300 uppercase tracking-wider">
              Reported Paying (&gt; ₹0)
            </p>
            <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
              {totalValidCount} <span className="text-xs font-normal text-slate-500">Beneficiaries</span>
            </p>
          </div>
          <Users className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500/50 shrink-0" />
        </div>
      </div>
    </GlassCard>
  );
});
