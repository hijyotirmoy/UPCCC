"use client";

import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  Legend,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { Users, User, Heart, Sparkles, Filter, Activity } from "lucide-react";

interface BeneficiaryAgeDemographicsProps {
  records: BeneficiaryRecord[];
  customTitle?: string;
  customSubtitle?: string;
  headerAction?: React.ReactNode;
}

const ageExtractorCache = new WeakMap<BeneficiaryRecord, number | null>();

// 1. Robust Age Extractor (> 0, non-zero, ignoring NA, text, and blanks) - WeakMap cached
export function extractValidAge(r: BeneficiaryRecord): number | null {
  if (!r) return null;
  const cached = ageExtractorCache.get(r);
  if (cached !== undefined) return cached;

  let rawAge: any = null;

  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("could you please confirm your age") ||
        cleanKey.includes("confirm your age") ||
        cleanKey.includes("confirm age") ||
        cleanKey === "age" ||
        cleanKey.includes("beneficiary age") ||
        cleanKey.includes("patient age") ||
        cleanKey.includes("ip age") ||
        cleanKey.includes("years")
      ) {
        if (val !== undefined && val !== null && val !== "") {
          rawAge = val;
          break;
        }
      }
    }
  }

  if (rawAge === null || rawAge === undefined || rawAge === "") {
    if (r.age !== undefined && r.age !== null) {
      rawAge = r.age;
    }
  }

  if (rawAge === null || rawAge === undefined) {
    ageExtractorCache.set(r, null);
    return null;
  }

  const str = String(rawAge).trim().toLowerCase();
  if (
    !str ||
    str === "0" ||
    str === "00" ||
    str === "000" ||
    str === "na" ||
    str === "n/a" ||
    str === "null" ||
    str === "nil" ||
    str === "none" ||
    str === "-" ||
    str === "--" ||
    str === "undefined"
  ) {
    ageExtractorCache.set(r, null);
    return null;
  }

  const match = str.match(/\d+(\.\d+)?/);
  if (!match) {
    ageExtractorCache.set(r, null);
    return null;
  }

  const num = parseFloat(match[0]);
  if (isNaN(num) || num <= 0 || num > 120) {
    ageExtractorCache.set(r, null);
    return null;
  }

  const res = Math.round(num);
  ageExtractorCache.set(r, res);
  return res;
}

const genderForAgeCache = new WeakMap<BeneficiaryRecord, "IP" | "IW" | null>();

// 2. Robust Gender Extractor (Confirm the Gender -> IP / IW) - WeakMap cached
export function extractGenderForAge(r: BeneficiaryRecord): "IP" | "IW" | null {
  if (!r) return null;
  const cached = genderForAgeCache.get(r);
  if (cached !== undefined) return cached;

  let rawText = "";

  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("confirm the gender") ||
        cleanKey.includes("confirm gender") ||
        cleanKey.includes("gender") ||
        cleanKey.includes("ip/iw") ||
        cleanKey.includes("ip / iw") ||
        cleanKey.includes("ip_iw") ||
        cleanKey.includes("beneficiary type") ||
        cleanKey.includes("ip type") ||
        cleanKey === "sex" ||
        cleanKey === "type"
      ) {
        const str = String(val || "").trim();
        if (str) {
          rawText = str;
          break;
        }
      }
    }
  }

  if (!rawText && r.gender) {
    rawText = r.gender;
  }

  const s = rawText.trim().toLowerCase();
  if (
    !s ||
    s === "-" ||
    s === "na" ||
    s === "n/a" ||
    s === "null" ||
    s === "nil" ||
    s === "none" ||
    s === "undefined" ||
    s === "0" ||
    s === "00"
  ) {
    genderForAgeCache.set(r, null);
    return null;
  }

  let res: "IP" | "IW" | null = null;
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

  genderForAgeCache.set(r, res);
  return res;
}

// 10-Year Cohort definitions (Target demographic: 40+ Years)
const AGE_BRACKETS = [
  { id: "40_49", label: "40 – 50 Years", min: 40, max: 50, color: "#8b5cf6" },
  { id: "50_59", label: "50 – 60 Years", min: 51, max: 60, color: "#ec4899" },
  { id: "60p", label: "60+ Years", min: 61, max: 120, color: "#f97316" },
];

export const BeneficiaryAgeDemographics: React.FC<BeneficiaryAgeDemographicsProps> = React.memo(({ records, customTitle, customSubtitle, headerAction }) => {
  const [filterMode, setFilterMode] = useState<"all" | "ip" | "iw">("all");

  const displayTitle = customTitle || "Beneficiary Age Demographics";
  const displaySubtitle = customSubtitle || "";

  // Calculate age data & cohorts in an ultra-fast single pass
  const stats = useMemo(() => {
    let totalAgeSum = 0;
    let ipSum = 0;
    let ipCount = 0;
    let iwSum = 0;
    let iwCount = 0;
    let unspecifiedCount = 0;
    let validCount = 0;

    // Fast counters for brackets (40+ cohorts)
    const bracketCounts: Record<string, { total: number; ip: number; iw: number; other: number }> = {
      "40_49": { total: 0, ip: 0, iw: 0, other: 0 },
      "50_59": { total: 0, ip: 0, iw: 0, other: 0 },
      "60p": { total: 0, ip: 0, iw: 0, other: 0 },
    };

    if (Array.isArray(records)) {
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        if (r.isHidden) continue;
        const age = extractValidAge(r);
        if (age === null || age < 40) continue;

        const gender = extractGenderForAge(r);
        validCount++;
        totalAgeSum += age;

        if (gender === "IP") {
          ipCount++;
          ipSum += age;
        } else if (gender === "IW") {
          iwCount++;
          iwSum += age;
        } else {
          unspecifiedCount++;
        }

        // Match bracket
        let bracketKey = "60p";
        if (age <= 50) bracketKey = "40_49";
        else if (age <= 60) bracketKey = "50_59";

        const b = bracketCounts[bracketKey];
        b.total++;
        if (gender === "IP") b.ip++;
        else if (gender === "IW") b.iw++;
        else b.other++;
      }
    }

    const overallAvg = validCount > 0 ? (totalAgeSum / validCount).toFixed(1) : "0.0";
    const ipAvg = ipCount > 0 ? (ipSum / ipCount).toFixed(1) : "0.0";
    const iwAvg = iwCount > 0 ? (iwSum / iwCount).toFixed(1) : "0.0";

    const bracketData = AGE_BRACKETS.map((bracket) => {
      const b = bracketCounts[bracket.id] || { total: 0, ip: 0, iw: 0, other: 0 };
      const percentage = validCount > 0 ? ((b.total / validCount) * 100).toFixed(1) : "0.0";

      return {
        id: bracket.id,
        bracket: bracket.label,
        total: b.total,
        percentage: Number(percentage),
        ip: b.ip,
        iw: b.iw,
        other: b.other,
        color: bracket.color,
      };
    });

    // Peak cohort
    let peakCohort = bracketData[0];
    bracketData.forEach((b) => {
      if (b.total > (peakCohort?.total || 0)) {
        peakCohort = b;
      }
    });

    return {
      totalValidCount: validCount,
      ipCount,
      iwCount,
      overallAvg,
      ipAvg,
      iwAvg,
      bracketData,
      peakCohort,
    };
  }, [records]);

  // Filtered chart data based on user toggle
  const chartData = useMemo(() => {
    return stats.bracketData.map((d) => {
      let count = d.total;
      if (filterMode === "ip") count = d.ip;
      if (filterMode === "iw") count = d.iw;

      const baseTotal =
        filterMode === "ip" ? stats.ipCount : filterMode === "iw" ? stats.iwCount : stats.totalValidCount;
      const pct = baseTotal > 0 ? ((count / baseTotal) * 100).toFixed(1) : "0.0";

      return {
        ...d,
        displayCount: count,
        displayPercentage: Number(pct),
      };
    });
  }, [stats, filterMode]);

  // Custom Chart Tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 text-xs space-y-2 min-w-[190px]">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.color }} />
            <p className="font-bold text-slate-900 dark:text-white">{data.bracket}</p>
          </div>
          <div className="space-y-1 font-mono text-[11px]">
            <div className="flex justify-between items-center text-slate-700 dark:text-slate-300">
              <span>Total Beneficiaries:</span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {data.total.toLocaleString()} ({data.percentage}%)
              </strong>
            </div>
            <div className="flex justify-between items-center text-blue-600 dark:text-blue-400">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#065fd4]" />
                IP (Male):
              </span>
              <strong className="font-bold">{data.ip.toLocaleString()}</strong>
            </div>
            <div className="flex justify-between items-center text-pink-600 dark:text-pink-400">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ec4899]" />
                IW (Female):
              </span>
              <strong className="font-bold">{data.iw.toLocaleString()}</strong>
            </div>
            {data.other > 0 && (
              <div className="flex justify-between items-center text-slate-500 dark:text-slate-400 pt-0.5 border-t border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  Gender NA / Unspecified:
                </span>
                <strong className="font-bold">{data.other.toLocaleString()}</strong>
              </div>
            )}
          </div>
        </div>
      );
    };
    return null;
  };

  return (
    <GlassCard className="p-4 sm:p-5 space-y-4">
      {/* Header with Title on Left, Mode Switcher on Right */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        {/* Left: Icon & Title */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="p-1.5 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800">
            <Users className="w-4 h-4" />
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

        {/* Right: Filter Switcher & Pin Button */}
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs shrink-0">
            <button
              onClick={() => setFilterMode("all")}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                filterMode === "all"
                  ? "bg-white dark:bg-slate-800 text-[#065fd4] dark:text-indigo-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              All ({stats.totalValidCount})
            </button>
            <button
              onClick={() => setFilterMode("ip")}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                filterMode === "ip"
                  ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              IP Only ({stats.ipCount})
            </button>
            <button
              onClick={() => setFilterMode("iw")}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                filterMode === "iw"
                  ? "bg-white dark:bg-slate-800 text-pink-600 dark:text-pink-400 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              }`}
            >
              IW Only ({stats.iwCount})
            </button>
          </div>
          {headerAction}
        </div>
      </div>

      {/* Top 4 Key Summary Pill Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {/* Card 1: Overall Average Age */}
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 uppercase tracking-wider truncate">Overall Mean Age</p>
            <div className="flex items-baseline gap-1">
              <span className="text-base sm:text-xl font-black font-mono text-slate-900 dark:text-white">
                {stats.overallAvg}
              </span>
              <span className="text-[10px] sm:text-xs text-slate-500">Yrs</span>
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-400 font-mono truncate">{stats.totalValidCount.toLocaleString()} Valid Records</p>
          </div>
        </div>

        {/* Card 2: IP (Male) Average Age */}
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-sky-50 dark:bg-sky-950/60 text-[#0284c7] dark:text-sky-400 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0">
            <User className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 uppercase tracking-wider truncate">IP (Male) Mean Age</p>
            <div className="flex items-baseline gap-1">
              <span className="text-base sm:text-xl font-black font-mono text-blue-600 dark:text-sky-400">
                {stats.ipAvg}
              </span>
              <span className="text-[10px] sm:text-xs text-slate-500">Yrs</span>
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-400 font-mono truncate">{stats.ipCount.toLocaleString()} Insured Persons</p>
          </div>
        </div>

        {/* Card 3: IW (Female) Average Age */}
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-pink-50 dark:bg-pink-950/60 text-[#ec4899] dark:text-pink-400 border border-pink-200 dark:border-pink-800 flex items-center justify-center shrink-0">
            <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 uppercase tracking-wider truncate">IW (Female) Mean Age</p>
            <div className="flex items-baseline gap-1">
              <span className="text-base sm:text-xl font-black font-mono text-pink-600 dark:text-pink-400">
                {stats.iwAvg}
              </span>
              <span className="text-[10px] sm:text-xs text-slate-500">Yrs</span>
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-400 font-mono truncate">{stats.iwCount.toLocaleString()} Insured Women</p>
          </div>
        </div>

        {/* Card 4: Peak 10-Year Age Cohort */}
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 uppercase tracking-wider truncate">Peak Age Cohort</p>
            <div className="flex items-baseline gap-1">
              <span className="text-sm sm:text-lg font-black text-purple-600 dark:text-purple-400 truncate">
                {stats.peakCohort?.bracket || "N/A"}
              </span>
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-400 font-mono truncate">
              {stats.peakCohort?.total || 0} Beneficiaries ({stats.peakCohort?.percentage || 0}%)
            </p>
          </div>
        </div>
      </div>

      {/* Horizontal Bar Chart (10-Year Age Cohort Distribution) */}
      <div className="pt-2">
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{
                top: 10,
                right: typeof window !== "undefined" && window.innerWidth < 640 ? 10 : 25,
                left: typeof window !== "undefined" && window.innerWidth < 640 ? -22 : 15,
                bottom: 5,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" horizontal={false} />
              <XAxis
                type="number"
                stroke="#64748b"
                fontSize={10}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
              />
              <YAxis
                dataKey="bracket"
                type="category"
                stroke="#64748b"
                tick={{ fontSize: typeof window !== "undefined" && window.innerWidth < 640 ? 10 : 11, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
                width={typeof window !== "undefined" && window.innerWidth < 640 ? 68 : 95}
              />
              <Tooltip content={<CustomTooltip />} cursor={false} />

              {filterMode === "all" ? (
                <>
                  <Bar dataKey="ip" name="IP (Insured Person)" stackId="a" fill="#065fd4" radius={[0, 0, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="iw" name="IW (Insured Woman)" stackId="a" fill="#ec4899" radius={[0, 0, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="other" name="Unspecified / Gender NA" stackId="a" fill="#94a3b8" radius={[0, 4, 4, 0]} maxBarSize={28} />
                </>
              ) : filterMode === "ip" ? (
                <Bar dataKey="ip" name="IP (Male)" fill="#065fd4" radius={[0, 4, 4, 0]} maxBarSize={28} />
              ) : (
                <Bar dataKey="iw" name="IW (Female)" fill="#ec4899" radius={[0, 4, 4, 0]} maxBarSize={28} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Footer Age Cohort Quick Legend */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3 flex-wrap text-xs">
        <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
          <span className="w-2.5 h-2.5 rounded-full bg-[#065fd4]" />
          <span>IP (Insured Person / Male)</span>
        </span>
        <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
          <span className="w-2.5 h-2.5 rounded-full bg-[#ec4899]" />
          <span>IW (Insured Woman / Female)</span>
        </span>
        <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
          <span className="w-2.5 h-2.5 rounded-full bg-[#94a3b8]" />
          <span>Unspecified / Gender NA</span>
        </span>
      </div>
    </GlassCard>
  );
});
