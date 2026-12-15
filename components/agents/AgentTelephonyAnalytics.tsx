"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Coffee,
  Headphones,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Timer,
  Users,
  X,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { subscribeHiddenCZentrixAgents, CZ_AGENT_IDS } from "@/lib/czentrixAgentVisibility";
import { formatDurationHoursMins, formatDurationMinSec } from "@/lib/czentrixMetrics";

interface AgentTelephonyAnalyticsProps {
  startDate?: string;
  endDate?: string;
  selectedAgentFilter?: string;
  onAvailableAgentsChange?: (names: string[]) => void;
}

interface CzAttributedAgentRow {
  agent_name: string;
  czentrix_ids: string[];
  active_days: number;
  total_calls: number;
  connected_calls: number;
  connect_rate: number;
  outbound_dialed: number;
  outbound_connected: number;
  inbound_recv: number;
  inbound_answered: number;
  missing_forms?: number;
  total_handling_sec: number;
  total_talk_sec: number;
  avg_talk_sec: number;
  avg_handling_sec: number;
  avg_daily_talk_sec: number;
  avg_daily_free_sec: number;
  avg_daily_break_sec: number;
  avg_daily_wrap_sec: number;
}

const CZ_AGENT_ANALYTICS_CACHE_KEY = "ekms_cz_attributed_agent_analytics_v1";

const DEFAULT_ID_NAMES: Record<string, string> = {
  "460760": "Esha Doley",
  "460761": "Joysmita Tete",
  "460762": "Himangshu Bezbaruah",
  "460763": "Ankita Barichowa",
};

const KNOWN_CRM_AGENTS: string[] = [
  "Ankita Barichowa",
  "Ankita Gogoi",
  "Bhargav Konwar",
  "Esha Doley",
  "Himangshu Bezbaruah",
  "Joysmita Tete",
  "Jyotirmoy Choudhury",
  "Kaushik Das",
  "Mohsin Ansari",
  "Munmi Boruah",
  "Neha Thakur",
  "Seema Das",
  "Shanti Pegu",
];

function normalizeAgentDisplayName(name: string): string {
  return String(name || "").replace(/\s+/g, " ").trim();
}

function isExcludedAgentName(name: string): boolean {
  return /kris(h)?[au]b\s*kalita/i.test(normalizeAgentDisplayName(name));
}

const CZ_TABLE_COLUMNS = [
  "Agent",
  "CZ ID",
  "Total Calls",
  "Connected",
  "Outbound (Dialed / Conn)",
  "Inbound (Recv / Ans)",
  "Missing Forms",
  "Total Handling",
  "Avg Talk",
  "Avg Daily Free",
  "Avg Daily Break",
];

function CrmAnalyticsSummaryBanner({
  totals,
  subtitle,
}: {
  totals?: CrmAgentStats | null;
  subtitle?: string | null;
}) {
  const hasData = Boolean(totals);
  const inPct =
    totals && totals.totalCalls > 0
      ? ((totals.inboundRecv / totals.totalCalls) * 100).toFixed(1)
      : "0.0";
  const outPct =
    totals && totals.totalCalls > 0
      ? ((totals.outboundDialed / totals.totalCalls) * 100).toFixed(1)
      : "0.0";

  return (
    <GlassCard className="p-4 sm:p-5 border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/30 dark:from-emerald-950/20 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm">
            <Headphones className="w-4 h-4" />
          </div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
            Agent Analytics with CRM forms
          </h2>
        </div>
        {subtitle && (
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {subtitle}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl p-3.5 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1">
            <PhoneCall className="w-3 h-3" /> Total Calls (Forms)
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            {hasData ? totals!.totalCalls.toLocaleString("en-IN") : <span className="text-slate-400 dark:text-slate-600">—</span>}
          </div>
        </div>

        <div className="rounded-xl p-3.5 bg-white/90 dark:bg-slate-900/90 border border-emerald-200/70 dark:border-emerald-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <PhoneIncoming className="w-3 h-3" /> Total Inbound
          </div>
          {hasData ? (
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                {totals!.inboundRecv.toLocaleString("en-IN")}
              </span>
              <span className="text-[11px] font-mono text-slate-400">({inPct}%)</span>
            </div>
          ) : (
            <div className="text-2xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3.5 bg-white/90 dark:bg-slate-900/90 border border-blue-200/70 dark:border-blue-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1">
            <PhoneOutgoing className="w-3 h-3" /> Total Outbound
          </div>
          {hasData ? (
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-black font-mono text-blue-600 dark:text-blue-400">
                {totals!.outboundDialed.toLocaleString("en-IN")}
              </span>
              <span className="text-[11px] font-mono text-slate-400">({outPct}%)</span>
            </div>
          ) : (
            <div className="text-2xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>
      </div>
    </GlassCard>
  );
}

function CrmAgentFormsTable({
  agents,
  agentStatsMap,
  headerAction,
}: {
  agents: { id: string; name: string }[];
  agentStatsMap?: Record<string, CrmAgentStats> | null;
  headerAction?: React.ReactNode;
}) {
  return (
    <GlassCard className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-600" />
          Agent Call Analytics (CRM)
        </h3>
        {headerAction}
      </div>

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
              <th className="py-2.5 px-3">Agent</th>
              <th className="py-2.5 px-3 text-right">Total Calls (Forms)</th>
              <th className="py-2.5 px-3 text-right">Total Inbound</th>
              <th className="py-2.5 px-3 text-right">Total Outbound</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {agents.map((ag, idx) => {
              const st = agentStatsMap?.[ag.name.toLowerCase()];
              return (
                <tr
                  key={ag.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[10px] flex items-center justify-center border border-emerald-200/70 dark:border-emerald-800">
                        {idx + 1}
                      </span>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {ag.name}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                    {st ? st.totalCalls.toLocaleString("en-IN") : <span className="font-normal text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {st ? st.inboundRecv.toLocaleString("en-IN") : <span className="font-normal text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                    {st ? st.outboundDialed.toLocaleString("en-IN") : <span className="font-normal text-slate-400">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}

function AgentAnalyticsEmptyTable({
  title,
  agents,
  agentStatsMap,
  headerAction,
}: {
  title: string;
  agents: { id: string; name: string; czIds?: string[] }[];
  agentStatsMap?: Record<string, CrmAgentStats & { czIds?: string[] }> | null;
  headerAction?: React.ReactNode;
}) {
  return (
    <GlassCard className="p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          {title}
        </h3>
        {headerAction}
      </div>

      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider font-bold">
              {CZ_TABLE_COLUMNS.map((col, idx) => (
                <th
                  key={col}
                  className={`py-2.5 px-3 ${idx <= 1 ? "" : "text-right"}`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {agents.map((ag, idx) => {
              const st = agentStatsMap?.[ag.name.toLowerCase()];
              const connPct =
                st && st.totalCalls > 0
                  ? ((st.connectedCalls / st.totalCalls) * 100).toFixed(1)
                  : "0.0";
              const czIds = st?.czIds || ag.czIds || [];
              return (
                <tr
                  key={ag.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-[10px] flex items-center justify-center border border-indigo-200/70 dark:border-indigo-800">
                        {idx + 1}
                      </span>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {ag.name}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {czIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {czIds.map((cid) => (
                          <span
                            key={cid}
                            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[10px] text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700"
                          >
                            {cid}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-mono text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                    {st ? st.totalCalls.toLocaleString("en-IN") : <span className="font-normal text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {st ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {st.connectedCalls.toLocaleString("en-IN")}{" "}
                        <span className="text-[10px] text-slate-400 font-normal">({connPct}%)</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {st ? (
                      <>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {st.outboundDialed.toLocaleString("en-IN")}
                        </span>{" "}
                        <span className="text-slate-400">/</span>{" "}
                        <span className="font-bold text-blue-600 dark:text-blue-400">
                          {st.outboundConnected.toLocaleString("en-IN")}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {st ? (
                      <>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {st.inboundRecv.toLocaleString("en-IN")}
                        </span>{" "}
                        <span className="text-slate-400">/</span>{" "}
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {st.inboundAnswered.toLocaleString("en-IN")}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {st && st.missingForms !== undefined ? (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold ${
                          st.missingForms > 0
                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                            : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                        }`}
                      >
                        {st.missingForms.toLocaleString("en-IN")}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                    {st && st.totalHandlingSec !== undefined ? formatDurationHoursMins(st.totalHandlingSec) : <span className="font-normal text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {st && st.avgTalkSec !== undefined ? formatDurationMinSec(st.avgTalkSec) : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {st && st.avgDailyFreeSec !== undefined ? formatDurationHoursMins(st.avgDailyFreeSec) : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    {st && st.avgDailyBreakSec !== undefined ? formatDurationHoursMins(st.avgDailyBreakSec) : <span className="font-normal text-slate-400">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}

interface CrmAgentStats {
  totalCalls: number;
  connectedCalls: number;
  outboundDialed: number;
  outboundConnected: number;
  inboundRecv: number;
  inboundAnswered: number;
  missingForms?: number;
  totalHandlingSec?: number;
  totalTalkSec?: number;
  avgTalkSec?: number;
  avgHandlingSec?: number;
  avgDailyTalkSec?: number;
  avgDailyFreeSec?: number;
  avgDailyBreakSec?: number;
  avgDailyWrapSec?: number;
}

interface CrmSyncCache {
  syncTime: string;
  fromDate: string;
  toDate: string;
  campaigns: string[];
  totalForms: number;
  byAgent: Record<string, CrmAgentStats>;
  totals: CrmAgentStats;
  byDateAgent?: Record<string, Record<string, CrmAgentStats>>;
}

interface CrmCampaignOption {
  id: string;
  name: string;
  label: string;
  surveyForms: { id: string; label: string }[];
}

const CRM_AGENT_CACHE_KEY = "ekms_crm_agent_analytics_cache_v1";

function AgentAnalyticsSummaryBanner({
  title,
  totals,
  subtitle,
}: {
  title: string;
  totals?: CrmAgentStats | null;
  subtitle?: string | null;
}) {
  const hasData = Boolean(totals);
  const connPct =
    totals && totals.totalCalls > 0
      ? ((totals.connectedCalls / totals.totalCalls) * 100).toFixed(1)
      : "0.0";
  const outPct =
    totals && totals.outboundDialed > 0
      ? ((totals.outboundConnected / totals.outboundDialed) * 100).toFixed(1)
      : "0.0";
  const inPct =
    totals && totals.inboundRecv > 0
      ? ((totals.inboundAnswered / totals.inboundRecv) * 100).toFixed(1)
      : "0.0";

  return (
    <GlassCard className="p-4 sm:p-5 border border-indigo-200/70 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/50 via-white to-blue-50/40 dark:from-indigo-950/20 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
            <Headphones className="w-4 h-4" />
          </div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
            {title}
          </h2>
        </div>
        {subtitle && (
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {subtitle}
          </span>
        )}
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1">
            <PhoneCall className="w-3 h-3" /> Total Calls
          </div>
          {hasData ? (
            <>
              <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                {totals!.totalCalls.toLocaleString("en-IN")}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Connected:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {totals!.connectedCalls.toLocaleString("en-IN")}
                </strong>{" "}
                ({connPct}%)
              </div>
            </>
          ) : (
            <div className="text-xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-blue-200/70 dark:border-blue-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1">
            <PhoneOutgoing className="w-3 h-3" /> Outbound (Dialed / Conn)
          </div>
          {hasData ? (
            <>
              <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1">
                {totals!.outboundDialed.toLocaleString("en-IN")}{" "}
                <span className="text-slate-400 font-normal">/</span>{" "}
                <span className="text-blue-600 dark:text-blue-400">
                  {totals!.outboundConnected.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Connect Rate: {outPct}%</div>
            </>
          ) : (
            <div className="text-lg font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-emerald-200/70 dark:border-emerald-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <PhoneIncoming className="w-3 h-3" /> Inbound (Recv / Ans)
          </div>
          {hasData ? (
            <>
              <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1">
                {totals!.inboundRecv.toLocaleString("en-IN")}{" "}
                <span className="text-slate-400 font-normal">/</span>{" "}
                <span className="text-emerald-600 dark:text-emerald-400">
                  {totals!.inboundAnswered.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Answer Rate: {inPct}%</div>
            </>
          ) : (
            <div className="text-lg font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Total Call Handling
          </div>
          {hasData && totals!.totalHandlingSec !== undefined ? (
            <>
              <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                {formatDurationHoursMins(totals!.totalHandlingSec)}
              </div>
            </>
          ) : (
            <div className="text-xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-teal-200/70 dark:border-teal-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1">
            <Timer className="w-3 h-3" /> Avg Talk Time
          </div>
          {hasData && totals!.avgTalkSec !== undefined ? (
            <>
              <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                {formatDurationMinSec(totals!.avgTalkSec)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Total Talk: {formatDurationHoursMins(totals!.totalTalkSec || 0)}
              </div>
            </>
          ) : (
            <div className="text-xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-cyan-200/70 dark:border-cyan-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Avg Daily Free Time
          </div>
          {hasData && totals!.avgDailyFreeSec !== undefined ? (
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
              {formatDurationHoursMins(totals!.avgDailyFreeSec)}
            </div>
          ) : (
            <div className="text-xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>

        <div className="rounded-xl p-3 bg-white/90 dark:bg-slate-900/90 border border-rose-200/70 dark:border-rose-900/50 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <Coffee className="w-3 h-3" /> Avg Daily Break
          </div>
          {hasData && totals!.avgDailyBreakSec !== undefined ? (
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
              {formatDurationHoursMins(totals!.avgDailyBreakSec)}
            </div>
          ) : (
            <div className="text-xl font-black font-mono text-slate-400 dark:text-slate-600 mt-1">—</div>
          )}
        </div>
      </div>
    </GlassCard>
  );
}

export function AgentTelephonyAnalytics({
  startDate = "",
  endDate = "",
  selectedAgentFilter = "all",
  onAvailableAgentsChange,
}: AgentTelephonyAnalyticsProps) {
  const [hiddenAgentIds, setHiddenAgentIds] = useState<string[]>([]);
  const [archiveAgentNames, setArchiveAgentNames] = useState<string[]>([]);
  const [czAttributedRows, setCzAttributedRows] = useState<CzAttributedAgentRow[]>([]);
  const [serverCrmAnalytics, setServerCrmAnalytics] = useState<{
    by_agent: Record<string, CrmAgentStats>;
    totals: CrmAgentStats;
  } | null>(null);
  const [czSyncTime, setCzSyncTime] = useState<string | null>(null);
  const [syncingCzAttr, setSyncingCzAttr] = useState(false);
  const [showCzSyncModal, setShowCzSyncModal] = useState(false);
  const [czSyncFromDate, setCzSyncFromDate] = useState<string>(() =>
    startDate || new Date().toLocaleDateString("en-CA")
  );
  const [czSyncToDate, setCzSyncToDate] = useState<string>(() =>
    endDate || new Date().toLocaleDateString("en-CA")
  );
  const [czSyncError, setCzSyncError] = useState<string | null>(null);
  const excludedAgentSet = useMemo(() => new Set([...hiddenAgentIds, "460759"]), [hiddenAgentIds]);

  useEffect(() => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    if (startDate) setCzSyncFromDate(startDate);
    else setCzSyncFromDate(todayStr);
    if (endDate) setCzSyncToDate(endDate);
    else setCzSyncToDate(todayStr);
  }, [startDate, endDate]);

  // CRM Report Sync Modal & Synced Data State
  const [crmSyncedData, setCrmSyncedData] = useState<CrmSyncCache | null>(null);
  const [showCrmSyncModal, setShowCrmSyncModal] = useState(false);
  const [crmCampaigns, setCrmCampaigns] = useState<CrmCampaignOption[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([]);
  const [syncFromDate, setSyncFromDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [syncToDate, setSyncToDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [syncSurveyForm, setSyncSurveyForm] = useState<string>("all");
  const [syncStateFilter, setSyncStateFilter] = useState<string>("all");
  const [syncingCrm, setSyncingCrm] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CRM_AGENT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.byAgent) setCrmSyncedData(parsed);
      }
    } catch {}
  }, []);

  const openCrmSyncModal = async () => {
    setSyncError(null);
    setShowCrmSyncModal(true);
    if (crmCampaigns.length > 0) return;
    setLoadingCampaigns(true);
    try {
      const res = await fetch("/api/dhwani-crm/report", { cache: "no-store" });
      const json = await res.json();
      if (json?.success && Array.isArray(json.campaigns)) {
        setCrmCampaigns(json.campaigns);
        setSelectedCampaignIds(json.campaigns.map((c: CrmCampaignOption) => c.id));
      } else {
        setSyncError(json?.error || "Could not load CRM campaigns.");
      }
    } catch {
      setSyncError("Failed to connect to Dhwani CRM reports API.");
    } finally {
      setLoadingCampaigns(false);
    }
  };

  const availableSurveyForms = useMemo(() => {
    const map = new Map<string, string>();
    crmCampaigns
      .filter((c) => selectedCampaignIds.includes(c.id))
      .forEach((c) => {
        (c.surveyForms || []).forEach((sf) => {
          if (sf?.label) map.set(sf.label, sf.label);
        });
      });
    return Array.from(map.values()).sort();
  }, [crmCampaigns, selectedCampaignIds]);

  const toggleCampaignId = (id: string) => {
    setSelectedCampaignIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunCrmSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCampaignIds.length === 0) {
      setSyncError("Please select at least one campaign.");
      return;
    }
    setSyncError(null);
    setSyncingCrm(true);
    try {
      const res = await fetch("/api/dhwani-crm/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaigns: selectedCampaignIds,
          survey_form: syncSurveyForm !== "all" ? syncSurveyForm : undefined,
          state: syncStateFilter !== "all" ? syncStateFilter : undefined,
          from_date: syncFromDate || undefined,
          to_date: syncToDate || undefined,
        }),
      });
      const json = await res.json();
      if (!json?.success || !Array.isArray(json.records)) {
        setSyncError(json?.message || json?.error || "No records returned for selected filters.");
        return;
      }

      const newByDateAgent: Record<string, Record<string, CrmAgentStats>> = {};
      for (const r of json.records) {
        const cleanName = normalizeAgentDisplayName(r?.agentName || "");
        if (!cleanName || isExcludedAgentName(cleanName)) continue;
        const key = cleanName.toLowerCase();
        const rDate = String(r?.callDate || r?.submissionDate || syncFromDate || new Date().toLocaleDateString("en-CA")).slice(0, 10);
        if (!newByDateAgent[rDate]) newByDateAgent[rDate] = {};
        if (!newByDateAgent[rDate][key]) {
          newByDateAgent[rDate][key] = {
            totalCalls: 0,
            connectedCalls: 0,
            outboundDialed: 0,
            outboundConnected: 0,
            inboundRecv: 0,
            inboundAnswered: 0,
          };
        }
        const st = newByDateAgent[rDate][key];
        const ct = String(r?.callType || "").trim().toLowerCase();
        const cat = String(r?.category || "").trim().toLowerCase();
        const sub = String(r?.subCategory || "").trim().toLowerCase();
        const isIn = ct.includes("in") && !ct.includes("out");

        st.totalCalls += 1;
        if (isIn) {
          st.inboundRecv += 1;
          st.inboundAnswered += 1;
          st.connectedCalls += 1;
        } else {
          st.outboundDialed += 1;
          const isConn =
            (cat.includes("connect") && !cat.includes("not") && !cat.includes("un")) ||
            (sub.includes("answer") && !sub.includes("not") && !sub.includes("un"));
          if (isConn) {
            st.outboundConnected += 1;
            st.connectedCalls += 1;
          }
        }
      }

      // Merge with previously synced dates so syncing one date does not erase other dates
      const mergedByDateAgent: Record<string, Record<string, CrmAgentStats>> = {
        ...(crmSyncedData?.byDateAgent || {}),
        ...newByDateAgent,
      };
      const byAgent: Record<string, CrmAgentStats> = {};
      const totals: CrmAgentStats = {
        totalCalls: 0,
        connectedCalls: 0,
        outboundDialed: 0,
        outboundConnected: 0,
        inboundRecv: 0,
        inboundAnswered: 0,
      };
      for (const agMap of Object.values(mergedByDateAgent)) {
        for (const [key, st] of Object.entries(agMap)) {
          if (!byAgent[key]) {
            byAgent[key] = {
              totalCalls: 0,
              connectedCalls: 0,
              outboundDialed: 0,
              outboundConnected: 0,
              inboundRecv: 0,
              inboundAnswered: 0,
            };
          }
          byAgent[key].totalCalls += st.totalCalls;
          byAgent[key].connectedCalls += st.connectedCalls;
          byAgent[key].outboundDialed += st.outboundDialed;
          byAgent[key].outboundConnected += st.outboundConnected;
          byAgent[key].inboundRecv += st.inboundRecv;
          byAgent[key].inboundAnswered += st.inboundAnswered;

          totals.totalCalls += st.totalCalls;
          totals.connectedCalls += st.connectedCalls;
          totals.outboundDialed += st.outboundDialed;
          totals.outboundConnected += st.outboundConnected;
          totals.inboundRecv += st.inboundRecv;
          totals.inboundAnswered += st.inboundAnswered;
        }
      }

      const allSyncedDates = Object.keys(mergedByDateAgent).sort();
      const nextCache: CrmSyncCache = {
        syncTime: new Date().toISOString(),
        fromDate: allSyncedDates[0] || syncFromDate,
        toDate: allSyncedDates[allSyncedDates.length - 1] || syncToDate,
        campaigns: selectedCampaignIds,
        totalForms: totals.totalCalls,
        byAgent,
        totals,
        byDateAgent: mergedByDateAgent,
      };
      setCrmSyncedData(nextCache);
      try {
        localStorage.setItem(CRM_AGENT_CACHE_KEY, JSON.stringify(nextCache));
      } catch {}
      setShowCrmSyncModal(false);
    } catch {
      setSyncError("Failed to sync CRM report forms.");
    } finally {
      setSyncingCrm(false);
    }
  };

  useEffect(() => {
    return subscribeHiddenCZentrixAgents(setHiddenAgentIds);
  }, []);

  // Lightweight fetch for shift-attributed C-Zentrix agent analytics (~3KB) filtered by page date range
  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams({ view: "agent_analytics", t: String(Date.now()) });
    if (startDate) params.set("from", startDate);
    if (endDate) params.set("to", endDate);

    if (!startDate && !endDate) {
      try {
        const cached = localStorage.getItem(CZ_AGENT_ANALYTICS_CACHE_KEY);
        if (cached) {
          const p = JSON.parse(cached);
          if (Array.isArray(p?.agent_czentrix_analytics)) {
            setCzAttributedRows(p.agent_czentrix_analytics);
            setCzSyncTime(p.sync_time || null);
          }
        }
      } catch {}
    }

    fetch(`/api/crm-czentrix?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!mounted || !res?.data) return;
        if (Array.isArray(res.data.agent_czentrix_analytics)) {
          setCzAttributedRows(res.data.agent_czentrix_analytics);
          setCzSyncTime(res.data.sync_time || null);
          setServerCrmAnalytics(res.data.crm_agent_analytics || null);
          if (!startDate && !endDate) {
            try {
              localStorage.setItem(CZ_AGENT_ANALYTICS_CACHE_KEY, JSON.stringify(res.data));
            } catch {}
          }
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [startDate, endDate]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/dhwani-crm/archive?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!mounted || !Array.isArray(res?.data?.forms)) return;
        const s = new Set<string>();
        for (const f of res.data.forms) {
          const clean = normalizeAgentDisplayName(f?.agent_name || "");
          if (clean && !isExcludedAgentName(clean)) s.add(clean);
        }
        setArchiveAgentNames(Array.from(s));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSyncCzAttribution = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCzSyncError(null);
    setSyncingCzAttr(true);
    try {
      const todayStr = new Date().toLocaleDateString("en-CA");
      const from = czSyncFromDate || todayStr;
      const to = czSyncToDate || todayStr;
      const res = await fetch("/api/crm-czentrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from_date: from, to_date: to, force: true }),
      });
      const json = await res.json();
      if (json?.success) {
        const viewParams = new URLSearchParams({ view: "agent_analytics", t: String(Date.now()) });
        if (startDate) viewParams.set("from", startDate);
        if (endDate) viewParams.set("to", endDate);
        const viewRes = await fetch(`/api/crm-czentrix?${viewParams.toString()}`, { cache: "no-store" });
        const viewJson = viewRes.ok ? await viewRes.json() : null;
        const rows = viewJson?.data?.agent_czentrix_analytics || json?.data?.agent_czentrix_analytics || [];
        const syncTs = viewJson?.data?.sync_time || json?.data?.sync_time || new Date().toISOString();
        setCzAttributedRows(rows);
        setCzSyncTime(syncTs);
        if (viewJson?.data?.crm_agent_analytics !== undefined) {
          setServerCrmAnalytics(viewJson.data.crm_agent_analytics || null);
        }
        try {
          localStorage.setItem(
            CZ_AGENT_ANALYTICS_CACHE_KEY,
            JSON.stringify({
              sync_time: syncTs,
              date_range: viewJson?.data?.date_range || json?.data?.date_range,
              agent_czentrix_analytics: rows,
            })
          );
        } catch {}
        setShowCzSyncModal(false);
      } else {
        setCzSyncError(json?.message || "Failed to attribute C-Zentrix calls.");
      }
    } catch {
      setCzSyncError("Failed to connect to C-Zentrix correlation API.");
    } finally {
      setSyncingCzAttr(false);
    }
  };

  const { czAgents, czStatsMap, czTotals, crmAgents, crmStatsMap, crmTotals, crmTotalForms, allAgentNames } = useMemo(() => {
    const mergedSet = new Set<string>(KNOWN_CRM_AGENTS);
    CZ_AGENT_IDS.filter((id) => !excludedAgentSet.has(id)).forEach((id) => {
      const mapped = DEFAULT_ID_NAMES[id];
      if (mapped && !isExcludedAgentName(mapped)) mergedSet.add(mapped);
    });
    archiveAgentNames.forEach((n) => {
      if (!isExcludedAgentName(n)) mergedSet.add(n);
    });
    Object.keys(crmSyncedData?.byAgent || {}).forEach((k) => {
      const display =
        KNOWN_CRM_AGENTS.find((n) => n.toLowerCase() === k) ||
        k.replace(/\b\w/g, (c) => c.toUpperCase());
      if (!isExcludedAgentName(display)) mergedSet.add(display);
    });

    const czMap: Record<string, CrmAgentStats & { czIds?: string[] }> = {};
    const unassignedNames: string[] = [];
    let totCalls = 0;
    let totConn = 0;
    let totOutDial = 0;
    let totOutConn = 0;
    let totInRecv = 0;
    let totInAns = 0;
    let totHandle = 0;
    let totTalk = 0;
    let sumDailyTalk = 0;
    let sumDailyFree = 0;
    let sumDailyBreak = 0;
    let sumDailyWrap = 0;
    let activeAttrCount = 0;

    for (const row of czAttributedRows) {
      const clean = normalizeAgentDisplayName(row.agent_name);
      if (!clean || isExcludedAgentName(clean) || clean.includes("460759")) continue;
      const cleanIds = (row.czentrix_ids || []).filter((id) => id !== "460759");
      if (clean.startsWith("Unassigned")) {
        unassignedNames.push(clean);
      } else {
        mergedSet.add(clean);
      }
      czMap[clean.toLowerCase()] = {
        czIds: cleanIds,
        totalCalls: row.total_calls,
        connectedCalls: row.connected_calls,
        outboundDialed: row.outbound_dialed,
        outboundConnected: row.outbound_connected,
        inboundRecv: row.inbound_recv,
        inboundAnswered: row.inbound_answered,
        missingForms: row.missing_forms ?? 0,
        totalHandlingSec: row.total_handling_sec,
        totalTalkSec: row.total_talk_sec,
        avgTalkSec: row.avg_talk_sec,
        avgHandlingSec: row.avg_handling_sec,
        avgDailyTalkSec: row.avg_daily_talk_sec,
        avgDailyFreeSec: row.avg_daily_free_sec,
        avgDailyBreakSec: row.avg_daily_break_sec,
        avgDailyWrapSec: row.avg_daily_wrap_sec,
      };
      totCalls += row.total_calls;
      totConn += row.connected_calls;
      totOutDial += row.outbound_dialed;
      totOutConn += row.outbound_connected;
      totInRecv += row.inbound_recv;
      totInAns += row.inbound_answered;
      totHandle += row.total_handling_sec;
      totTalk += row.total_talk_sec;
      sumDailyTalk += row.avg_daily_talk_sec;
      sumDailyFree += row.avg_daily_free_sec;
      sumDailyBreak += row.avg_daily_break_sec;
      sumDailyWrap += row.avg_daily_wrap_sec;
      activeAttrCount += 1;
    }

    const sortedKnownNames = Array.from(mergedSet).sort((a, b) => a.localeCompare(b));
    const czAllNames = [...sortedKnownNames, ...unassignedNames.sort()];
    const filterLower =
      selectedAgentFilter && selectedAgentFilter !== "all"
        ? normalizeAgentDisplayName(selectedAgentFilter).toLowerCase()
        : "";

    const filteredCzNames = filterLower
      ? czAllNames.filter((n) => n.toLowerCase() === filterLower)
      : czAllNames;
    const filteredCrmNames = filterLower
      ? sortedKnownNames.filter((n) => n.toLowerCase() === filterLower)
      : sortedKnownNames;

    // Sort C-Zentrix rows so agents with attributed calls appear at the top by totalCalls desc
    const czRows = filteredCzNames
      .map((name) => ({ id: `cz_${name}`, name }))
      .sort((a, b) => {
        const ca = czMap[a.name.toLowerCase()]?.totalCalls ?? -1;
        const cb = czMap[b.name.toLowerCase()]?.totalCalls ?? -1;
        if (ca !== cb) return cb - ca;
        return a.name.localeCompare(b.name);
      });

    const summaryTotals: CrmAgentStats | null =
      czAttributedRows.length > 0
        ? {
            totalCalls: totCalls,
            connectedCalls: totConn,
            outboundDialed: totOutDial,
            outboundConnected: totOutConn,
            inboundRecv: totInRecv,
            inboundAnswered: totInAns,
            totalHandlingSec: totHandle,
            totalTalkSec: totTalk,
            avgTalkSec: totConn > 0 ? Math.round(totTalk / totConn) : 0,
            avgHandlingSec: totConn > 0 ? Math.round(totHandle / totConn) : 0,
            avgDailyTalkSec: activeAttrCount > 0 ? Math.round(sumDailyTalk / activeAttrCount) : 0,
            avgDailyFreeSec: activeAttrCount > 0 ? Math.round(sumDailyFree / activeAttrCount) : 0,
            avgDailyBreakSec: activeAttrCount > 0 ? Math.round(sumDailyBreak / activeAttrCount) : 0,
            avgDailyWrapSec: activeAttrCount > 0 ? Math.round(sumDailyWrap / activeAttrCount) : 0,
          }
        : null;

    const crmFiltered = (() => {
      if (crmSyncedData?.byDateAgent) {
        const fByAgent: Record<string, CrmAgentStats> = {};
        const fTotals: CrmAgentStats = {
          totalCalls: 0,
          connectedCalls: 0,
          outboundDialed: 0,
          outboundConnected: 0,
          inboundRecv: 0,
          inboundAnswered: 0,
        };
        for (const [d, agMap] of Object.entries(crmSyncedData.byDateAgent)) {
          if (startDate && d < startDate) continue;
          if (endDate && d > endDate) continue;
          for (const [key, st] of Object.entries(agMap)) {
            if (!fByAgent[key]) {
              fByAgent[key] = {
                totalCalls: 0,
                connectedCalls: 0,
                outboundDialed: 0,
                outboundConnected: 0,
                inboundRecv: 0,
                inboundAnswered: 0,
              };
            }
            fByAgent[key].totalCalls += st.totalCalls;
            fByAgent[key].connectedCalls += st.connectedCalls;
            fByAgent[key].outboundDialed += st.outboundDialed;
            fByAgent[key].outboundConnected += st.outboundConnected;
            fByAgent[key].inboundRecv += st.inboundRecv;
            fByAgent[key].inboundAnswered += st.inboundAnswered;

            fTotals.totalCalls += st.totalCalls;
            fTotals.connectedCalls += st.connectedCalls;
            fTotals.outboundDialed += st.outboundDialed;
            fTotals.outboundConnected += st.outboundConnected;
            fTotals.inboundRecv += st.inboundRecv;
            fTotals.inboundAnswered += st.inboundAnswered;
          }
        }
        return {
          byAgent: fByAgent,
          totals: fTotals,
          totalForms: fTotals.totalCalls,
        };
      }
      if (serverCrmAnalytics) {
        return {
          byAgent: serverCrmAnalytics.by_agent,
          totals: serverCrmAnalytics.totals,
          totalForms: serverCrmAnalytics.totals.totalCalls,
        };
      }
      if (crmSyncedData && !startDate && !endDate) {
        return {
          byAgent: crmSyncedData.byAgent,
          totals: crmSyncedData.totals,
          totalForms: crmSyncedData.totalForms,
        };
      }
      return { byAgent: null, totals: null, totalForms: 0 };
    })();

    return {
      czAgents: czRows,
      czStatsMap: czAttributedRows.length > 0 ? czMap : null,
      czTotals: summaryTotals,
      crmAgents: filteredCrmNames.map((name) => ({ id: `crm_${name}`, name })),
      crmStatsMap: crmFiltered.byAgent,
      crmTotals: crmFiltered.totals,
      crmTotalForms: crmFiltered.totalForms,
      allAgentNames: sortedKnownNames,
    };
  }, [excludedAgentSet, archiveAgentNames, selectedAgentFilter, crmSyncedData, serverCrmAnalytics, czAttributedRows, startDate, endDate]);

  useEffect(() => {
    if (onAvailableAgentsChange) {
      onAvailableAgentsChange(allAgentNames);
    }
  }, [allAgentNames, onAvailableAgentsChange]);

  return (
    <div className="space-y-4">
      <AgentAnalyticsSummaryBanner
        title="C-Zentrix Agent Call & Productivity Analytics"
        totals={czTotals}
        subtitle={
          czSyncTime
            ? `Shift-attributed from 2026-12-14 (Synced: ${new Date(czSyncTime).toLocaleTimeString("en-IN")})`
            : null
        }
      />
      <AgentAnalyticsEmptyTable
        title="Agent Call Analytics (C-Zentrix)"
        agents={czAgents}
        agentStatsMap={czStatsMap}
        headerAction={
          <button
            type="button"
            onClick={() => {
              setCzSyncError(null);
              setShowCzSyncModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync C-Zentrix Attribution
          </button>
        }
      />

      {/* C-Zentrix Attribution Sync Popup Modal */}
      {showCzSyncModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sync C-Zentrix Shift Attribution
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCzSyncModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSyncCzAttribution} className="p-5 space-y-4 text-xs">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Extracts C-Zentrix Detailed Call Report &amp; CRM forms for the selected dates and attributes calls by phone, time, and shift.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    min="2026-08-24"
                    value={czSyncFromDate}
                    onChange={(e) => setCzSyncFromDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    min="2026-08-24"
                    value={czSyncToDate}
                    onChange={(e) => setCzSyncToDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
              </div>

              {czSyncError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {czSyncError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCzSyncModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncingCzAttr}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingCzAttr ? "animate-spin" : ""}`} />
                  {syncingCzAttr ? "Attributing Shifts..." : "Sync Now"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CrmAnalyticsSummaryBanner
        totals={crmTotals}
        subtitle={
          crmTotals
            ? `Synced ${crmTotalForms.toLocaleString("en-IN")} forms (${startDate || crmSyncedData?.fromDate || "2026-12-14"} → ${endDate || crmSyncedData?.toDate || "Latest"})`
            : null
        }
      />
      <CrmAgentFormsTable
        agents={crmAgents}
        agentStatsMap={crmStatsMap}
        headerAction={
          <button
            type="button"
            onClick={openCrmSyncModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync CRM Reports
          </button>
        }
      />

      {/* CRM Sync Popup Modal */}
      {showCrmSyncModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sync CRM Beneficiary Survey Pivot Report
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCrmSyncModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRunCrmSync} className="p-5 space-y-4 text-xs">
              {/* Multi-Select Campaign Name */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider">
                    Campaign (Multi-Select)
                  </label>
                  {crmCampaigns.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedCampaignIds(crmCampaigns.map((c) => c.id))}
                        className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCampaignIds([])}
                        className="text-slate-400 hover:underline font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {loadingCampaigns ? (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400">
                    Loading campaigns from Dhwani CRM...
                  </div>
                ) : (
                  <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/60">
                    {crmCampaigns.map((c) => {
                      const checked = selectedCampaignIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border ${
                                checked
                                  ? "bg-indigo-600 border-indigo-600 text-white"
                                  : "border-slate-300 dark:border-slate-600"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCampaignId(c.id)}
                              className="sr-only"
                            />
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{c.name}</div>
                              <div className="text-[10px] font-mono text-slate-400">{c.id}</div>
                            </div>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {c.surveyForms?.length || 0} forms
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Survey Form & State */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    Survey Form
                  </label>
                  <select
                    value={syncSurveyForm}
                    onChange={(e) => setSyncSurveyForm(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="all">All Survey Forms</option>
                    {availableSurveyForms.map((sf) => (
                      <option key={sf} value={sf}>
                        {sf}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={syncStateFilter === "all" ? "" : syncStateFilter}
                    onChange={(e) => setSyncStateFilter(e.target.value.trim() || "all")}
                    placeholder="All States"
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              {/* From Date -> To Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={syncFromDate}
                    onChange={(e) => setSyncFromDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={syncToDate}
                    onChange={(e) => setSyncToDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                  />
                </div>
              </div>

              {syncError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {syncError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCrmSyncModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncingCrm || loadingCampaigns}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingCrm ? "animate-spin" : ""}`} />
                  {syncingCrm ? "Syncing Forms..." : "Sync Now"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
