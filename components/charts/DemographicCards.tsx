"use client";

import React, { useMemo } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { BeneficiaryRecord } from "@/lib/types";
import { MapPin, Users2, HeartPulse } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";

interface DemographicCardsProps {
  records: BeneficiaryRecord[];
}

const DISTRICT_COLORS = ["#6366f1", "#38bdf8", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6", "#f43f5e"];

export const DemographicCards: React.FC<DemographicCardsProps> = ({ records }) => {
  const safeRecords = useMemo(() => {
    return Array.isArray(records) ? records.filter((r) => r && !r.isHidden) : [];
  }, [records]);

  // District breakdown
  const districtData = useMemo(() => {
    const map: Record<string, { district: string; count: number; confirmed: number }> = {};
    safeRecords.forEach((r) => {
      const d = r.district || "Unspecified";
      if (!map[d]) map[d] = { district: d, count: 0, confirmed: 0 };
      map[d].count += 1;
      if (r.slotConfirmed === "Confirmed") map[d].confirmed += 1;
    });

    return Object.values(map)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [safeRecords]);

  // Gender breakdown
  const genderData = useMemo(() => {
    let female = 0;
    let male = 0;
    let other = 0;
    safeRecords.forEach((r) => {
      if (r.gender === "Female") female++;
      else if (r.gender === "Male") male++;
      else other++;
    });
    const total = safeRecords.length || 1;
    return {
      female,
      male,
      other,
      femalePct: ((female / total) * 100).toFixed(1),
      malePct: ((male / total) * 100).toFixed(1),
    };
  }, [safeRecords]);

  // Average age
  const avgAge = useMemo(() => {
    const ages = safeRecords.map((r) => r.age).filter((a): a is number => typeof a === "number" && a > 0);
    if (ages.length === 0) return 42;
    return Math.round(ages.reduce((sum, a) => sum + a, 0) / ages.length);
  }, [safeRecords]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* District Volume Chart */}
      <GlassCard className="p-5 lg:col-span-2 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-400" />
              District-wise Reach & Conversions
            </h3>
            <p className="text-xs text-slate-400">Total calls attempted by target geographic district</p>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart data={districtData} layout="vertical" margin={{ top: 5, right: 20, left: 35, bottom: 5 }}>
              <XAxis type="number" stroke="#94a3b8" fontSize={10} tickLine={false} />
              <YAxis
                type="category"
                dataKey="district"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-slate-950/90 border border-slate-700/80 p-2.5 rounded-lg text-xs">
                        <p className="font-semibold text-white">{data.district}</p>
                        <p className="text-indigo-300">Total: {data.count}</p>
                        <p className="text-emerald-400">Confirmed Slots: {data.confirmed}</p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {districtData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={DISTRICT_COLORS[index % DISTRICT_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      {/* Demographics Summary (Gender & Age) */}
      <GlassCard className="p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <Users2 className="w-4 h-4 text-purple-400" />
            Beneficiary Demographics
          </h3>
          <p className="text-xs text-slate-400 mb-4">Gender distribution & avg age profile</p>

          {/* Gender Bars */}
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1 font-medium">
                <span className="text-pink-300">Female Beneficiaries</span>
                <span className="font-mono text-slate-300">
                  {genderData.female} ({genderData.femalePct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-pink-500 to-rose-500 rounded-full"
                  style={{ width: `${genderData.femalePct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1 font-medium">
                <span className="text-sky-300">Male Beneficiaries</span>
                <span className="font-mono text-slate-300">
                  {genderData.male} ({genderData.malePct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 rounded-full"
                  style={{ width: `${genderData.malePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Avg Age Metric */}
        <div className="pt-3 mt-3 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <HeartPulse className="w-4 h-4 text-emerald-400" />
            <span>Mean Beneficiary Age:</span>
          </div>
          <span className="text-base font-mono font-bold text-white">{avgAge} yrs</span>
        </div>
      </GlassCard>
    </div>
  );
};
