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
  CartesianGrid,
  LabelList,
} from "recharts";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord, SurveyFolder } from "@/lib/types";
import { fetchKpiManualOverrides, KpiManualOverrides } from "@/lib/firestoreService";
import { Target, Users, PhoneIncoming, CalendarCheck, HelpCircle, Building2 } from "lucide-react";

import { getKpiCardsLayout, KpiCardConfig } from "@/lib/dashboardLayout";
import { isStrictAnswered } from "./CallFunnelKPI";

interface CampaignOutcomesBarProps {
  records: BeneficiaryRecord[];
  selectedFolderId?: string | string[];
  folders?: SurveyFolder[];
  kpiCards?: KpiCardConfig[];
  customTitle?: string;
  customSubtitle?: string;
}

// Fast cache for unique beneficiary IDs so we don't scan all object keys repeatedly
const beneficiaryIdCache = new WeakMap<BeneficiaryRecord, string>();

// 1. Extract the unique beneficiary code from the "Beneficiary" column (e.g. 260820-02745)
export function getUniqueBeneficiaryId(r: BeneficiaryRecord): string {
  if (!r) return "";
  const cached = beneficiaryIdCache.get(r);
  if (cached !== undefined) return cached;

  let result = "";

  if (r.rawRow) {
    // 1. First priority: look for a column specifically named "Beneficiary", "Beneficiary Code", "Beneficiary ID", "IP Number", "IP No", "Name of the IP"
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_\-\.\/]+/g, "");
      if (
        cleanKey === "beneficiary" ||
        cleanKey === "beneficiarycode" ||
        cleanKey === "beneficiaryid" ||
        cleanKey === "beneficiaryno" ||
        cleanKey === "beneficiarynumber" ||
        cleanKey === "ipnumber" ||
        cleanKey === "ipno" ||
        cleanKey === "nameoftheip" ||
        cleanKey === "ipcode"
      ) {
        const strVal = String(val || "").trim();
        if (strVal && strVal !== "-" && strVal.toLowerCase() !== "na" && strVal.toLowerCase() !== "null" && strVal.toLowerCase() !== "undefined") {
          result = strVal;
          break;
        }
      }
    }

    // 2. Look for any value in rawRow matching the code pattern like "260820-02745"
    if (!result) {
      for (const [, val] of Object.entries(r.rawRow)) {
        const strVal = String(val || "").trim();
        if (strVal.match(/^\d{4,8}[-_/]\d+$/)) {
          result = strVal;
          break;
        }
      }
    }

    // 3. Check the very first column in the uploaded row
    if (!result) {
      const entries = Object.entries(r.rawRow);
      if (entries.length > 0) {
        const firstVal = String(entries[0][1] || "").trim();
        if (firstVal && firstVal !== "-" && firstVal.toLowerCase() !== "na" && firstVal.toLowerCase() !== "null" && firstVal.toLowerCase() !== "undefined") {
          result = firstVal;
        }
      }
    }
  }

  if (!result) {
    if (r.beneficiaryName && (r.beneficiaryName.match(/^\d{4,8}[-_/]\d+$/) || r.beneficiaryName.includes("-"))) {
      result = r.beneficiaryName.trim();
    } else if ((r as any).ipNumber && String((r as any).ipNumber).trim().length > 1) {
      result = String((r as any).ipNumber).trim();
    } else if (r.phone && r.phone.trim().length >= 4) {
      result = r.phone.trim();
    } else if (r.beneficiaryName && r.beneficiaryName.trim().length > 1) {
      result = r.beneficiaryName.trim();
    } else {
      result = r.id;
    }
  }

  beneficiaryIdCache.set(r, result);
  return result;
}

// 2. Check strictly if a record has the value "Answered" in the Sub Category column
export function isSubCategoryAnswered(r: BeneficiaryRecord): boolean {
  return isStrictAnswered(r);
}

// 3. Check if a record has a valid date in the appointment desk column
// e.g. "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?"
export function hasBookingDate(r: BeneficiaryRecord): boolean {
  if (r.preferredSlotDate && r.preferredSlotDate.trim().length >= 1) {
    const s = r.preferredSlotDate.trim().toLowerCase();
    if (s !== "-" && s !== "na" && s !== "n/a" && s !== "no" && s !== "nil" && s !== "none" && s !== "null" && s !== "undefined") {
      return true;
    }
  }
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      // Skip irrelevant date columns
      if (k.includes("followup") || k.includes("follow up") || k.includes("submission") || k.includes("call date")) {
        continue;
      }
      if (
        k.includes("desk is open") ||
        k.includes("which date/day") ||
        k.includes("which date") ||
        k.includes("suits you best") ||
        k.includes("9 am–12 pm") ||
        k.includes("9 am-12 pm") ||
        k.includes("appointment date") ||
        k.includes("slot date") ||
        k.includes("booking date")
      ) {
        const str = String(val || "").trim().toLowerCase();
        if (
          str.length >= 1 &&
          str !== "-" &&
          str !== "na" &&
          str !== "n/a" &&
          str !== "no" &&
          str !== "nil" &&
          str !== "none" &&
          str !== "null" &&
          str !== "undefined"
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export const CampaignOutcomesBar: React.FC<CampaignOutcomesBarProps> = React.memo(
  ({ records, selectedFolderId, folders, kpiCards, customTitle, customSubtitle }) => {
    const [overrides, setOverrides] = React.useState<KpiManualOverrides>({
      totalBeneficiaries: 0,
      folderBeneficiaries: {},
    });
    const [liveKpiCards, setLiveKpiCards] = React.useState<KpiCardConfig[]>(kpiCards || []);

    React.useEffect(() => {
      if (kpiCards) setLiveKpiCards(kpiCards);
    }, [kpiCards]);

    React.useEffect(() => {
      const handleKpiUpdate = (e: any) => {
        if (e.detail && Array.isArray(e.detail)) {
          setLiveKpiCards(e.detail);
        }
      };
      window.addEventListener("ekms_kpi_cards_updated", handleKpiUpdate);
      return () => window.removeEventListener("ekms_kpi_cards_updated", handleKpiUpdate);
    }, []);

    React.useEffect(() => {
      fetchKpiManualOverrides().then(setOverrides);
      const handleUpdate = (e: any) => {
        if (e.detail) setOverrides(e.detail);
        else fetchKpiManualOverrides().then(setOverrides);
      };
      window.addEventListener("ekms_kpi_overrides_updated", handleUpdate);
      return () => window.removeEventListener("ekms_kpi_overrides_updated", handleUpdate);
    }, []);

    // 1. Total Beneficiary Target pool calculation
    const totalBeneficiaryTarget = useMemo(() => {
      const folderIds = Array.isArray(selectedFolderId)
        ? selectedFolderId
        : selectedFolderId ? [selectedFolderId] : ["all"];

      const getTargetForFolder = (fId: string): number => {
        const byId = Number(overrides.folderBeneficiaries?.[fId]);
        if (!isNaN(byId) && byId > 0 && byId !== 6224) return byId;

        const fObj = folders?.find(
          (f) => f.id === fId || f.name.toLowerCase() === fId.toLowerCase()
        );
        if (fObj) {
          if (fObj.targetBeneficiaries && fObj.targetBeneficiaries > 0 && fObj.targetBeneficiaries !== 6224) {
            return fObj.targetBeneficiaries;
          }
          const byName = Number(
            overrides.folderBeneficiaries?.[fObj.name] ??
            overrides.folderBeneficiaries?.[fObj.name.toLowerCase()]
          );
          if (!isNaN(byName) && byName > 0 && byName !== 6224) return byName;
        }
        return 0;
      };

      if (!folderIds.includes("all") && folderIds.length > 0) {
        let sum = 0;
        let hasCustom = false;
        folderIds.forEach((fId) => {
          const val = getTargetForFolder(fId);
          if (val > 0) {
            sum += val;
            hasCustom = true;
          }
        });
        if (hasCustom) return sum;
      }

      let allSum = 0;
      if (folders && folders.length > 0) {
        folders.forEach((f) => {
          allSum += getTargetForFolder(f.id);
        });
        if (allSum > 0) return allSum;
      }

      if (overrides.folderBeneficiaries && Object.keys(overrides.folderBeneficiaries).length > 0) {
        const sum = Object.values(overrides.folderBeneficiaries).reduce((acc, v) => {
          const num = Number(v);
          return acc + (!isNaN(num) && num > 0 && num !== 6224 ? num : 0);
        }, 0);
        if (sum > 0) return sum;
      }

      return 0;
    }, [selectedFolderId, overrides, folders]);

    // 2. Deduplication & Funnel Calculations:
    // First calculate total unique beneficiary codes from the "Beneficiary" column (e.g. 260820-02745).
    // Then among those unique beneficiaries, calculate Answered calls and Bookings.
    const { uniqueCalledCount, uniqueSubCategoryCount, uniqueBookingsCount } = useMemo(() => {
      const activeRecords = Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];

      // Map: unique beneficiary code -> array of records for this beneficiary
      const beneficiaryMap = new Map<string, BeneficiaryRecord[]>();

      activeRecords.forEach((r) => {
        const uid = getUniqueBeneficiaryId(r);
        if (uid) {
          const list = beneficiaryMap.get(uid) || [];
          list.push(r);
          beneficiaryMap.set(uid, list);
        }
      });

      // 1. Total Unique Beneficiary Codes in the sheets
      const uniqueCalled = beneficiaryMap.size;

      // 2. Among the unique beneficiaries, count how many have Sub Category = "Answered"
      let uniqueAnswered = 0;

      // 3. Among the unique beneficiaries, count how many have a valid appointment booking date
      let uniqueBooked = 0;

      beneficiaryMap.forEach((recs) => {
        const hasAnswered = recs.some((r) => isSubCategoryAnswered(r));
        if (hasAnswered) {
          uniqueAnswered++;
        }

        const hasBooking = recs.some((r) => hasBookingDate(r));
        if (hasBooking) {
          uniqueBooked++;
        }
      });

      return {
        uniqueCalledCount: uniqueCalled,
        uniqueSubCategoryCount: uniqueAnswered,
        uniqueBookingsCount: uniqueBooked,
      };
    }, [records]);

    // Visited: connected directly with the VISITED KPI card
    const visitedCount = useMemo(() => {
      const cards = liveKpiCards.length > 0 ? liveKpiCards : (kpiCards || getKpiCardsLayout());
      const vCard = cards.find((c) => c.type === "visited");
      return typeof vCard?.manualValue === "number" ? vCard.manualValue : 0;
    }, [kpiCards, liveKpiCards]);

    // Chart Data representation with conversion rates from Total Beneficiary Target across all 5 bars
    const chartData = useMemo(() => {
      const basePool = totalBeneficiaryTarget > 0 ? totalBeneficiaryTarget : uniqueCalledCount;

      return [
        {
          name: "Total Beneficiary",
          shortName: "Target Pool",
          value: totalBeneficiaryTarget,
          displayValue: totalBeneficiaryTarget > 0 ? totalBeneficiaryTarget.toLocaleString("en-IN") : "Not Set",
          color: "#065fd4", // Brand Blue
          percentage: totalBeneficiaryTarget > 0 ? "100%" : "—",
          description: "Target baseline beneficiary pool",
        },
        {
          name: "Total Called",
          shortName: "Called",
          value: uniqueCalledCount,
          displayValue: uniqueCalledCount.toLocaleString("en-IN"),
          color: "#3b82f6", // Sky Blue
          percentage: basePool > 0 ? `${((uniqueCalledCount / basePool) * 100).toFixed(1)}%` : "100%",
          description: "Total called unique beneficiaries",
        },
        {
          name: "Total Answered",
          shortName: "Answered",
          value: uniqueSubCategoryCount,
          displayValue: uniqueSubCategoryCount.toLocaleString("en-IN"),
          color: "#8b5cf6", // Purple / Violet
          percentage: basePool > 0 ? `${((uniqueSubCategoryCount / basePool) * 100).toFixed(1)}%` : "0.0%",
          description: "Total answered beneficiary calls",
        },
        {
          name: "Total Bookings",
          shortName: "Bookings",
          value: uniqueBookingsCount,
          displayValue: uniqueBookingsCount.toLocaleString("en-IN"),
          color: "#10b981", // Emerald Green
          percentage: basePool > 0 ? `${((uniqueBookingsCount / basePool) * 100).toFixed(1)}%` : "0.0%",
          description: "Total confirmed appointment bookings",
        },
        {
          name: "Total Visited",
          shortName: "Visited",
          value: visitedCount,
          displayValue: visitedCount > 0 ? visitedCount.toLocaleString("en-IN") : "0",
          color: "#06b6d4", // Cyan / Teal
          percentage: basePool > 0 ? `${((visitedCount / basePool) * 100).toFixed(1)}%` : "0.0%",
          description: "Total beneficiaries who visited the health camp",
        },
      ];
    }, [totalBeneficiaryTarget, uniqueCalledCount, uniqueSubCategoryCount, uniqueBookingsCount, visitedCount]);

    return (
      <GlassCard className="p-4 sm:p-5 h-full flex flex-col justify-between min-h-[480px] max-h-[480px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-[#065fd4] dark:text-indigo-400" />
              <span>{customTitle || "Campaign Outcomes"}</span>
            </h3>
            {customSubtitle ? (
              <p className="text-xs text-slate-500 mt-0.5">
                {customSubtitle}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 font-bold shrink-0">
              {uniqueCalledCount.toLocaleString("en-IN")} Responses
            </span>
          </div>
        </div>

        {/* Recharts Bar Chart */}
        <div className="flex-1 w-full pt-2 min-h-[320px]">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={chartData}
              margin={{ top: 20, right: 20, left: 0, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
              <XAxis
                dataKey="shortName"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}
              />
              <Tooltip
                cursor={false}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-xs space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.color }} />
                          <span>{data.name}</span>
                        </div>
                        <div className="text-slate-900 dark:text-white font-mono font-bold text-sm">
                          {data.displayValue}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                          Conversion Rate: {data.percentage}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar
                dataKey="value"
                radius={[8, 8, 0, 0]}
                maxBarSize={55}
                isAnimationActive={true}
                animationDuration={1000}
                animationEasing="ease-out"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="displayValue"
                  position="top"
                  style={{ fill: "#64748b", fontSize: 11, fontWeight: 700, fontFamily: "monospace" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    );
  }
);

CampaignOutcomesBar.displayName = "CampaignOutcomesBar";
