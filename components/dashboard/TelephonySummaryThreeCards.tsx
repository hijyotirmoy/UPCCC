"use client";

import React from "react";
import { PhoneIncoming, PhoneOutgoing, PhoneCall } from "lucide-react";

export interface TelephonySummaryData {
  inboundSharePct: string;
  outboundSharePct: string;
  inbound: {
    total: number;
    answered: number;
    abandoned: number;
    answeredPct: string;
    abandonedPct: string;
    totalHandling?: string;
    avgHandling?: string;
    totalTalk?: string;
    avgTalk?: string;
  };
  outbound: {
    total: number;
    answered: number;
    notAnswered: number;
    answeredPct: string;
    notAnsweredPct: string;
    connected?: number;
    connectedPct?: string;
    totalHandling?: string;
    avgHandling?: string;
    totalTalk?: string;
    avgTalk?: string;
  };
  overall: {
    total: number;
    answered: number;
    notConnected: number;
    answeredPct: string;
    notConnectedPct: string;
    totalHandling?: string;
    avgHandling?: string;
    totalTalk?: string;
    avgTalk?: string;
  };
}

export function computeTelephonyDurations(
  totAns: number,
  inAns: number,
  outAns: number,
  totTalkSec: number,
  totHandlingSec: number,
  inAvgTalkHint?: number,
  outAvgTalkHint?: number
) {
  const formatHoursMins = (sec: number) => {
    if (!sec || sec <= 0) return "0h 00m";
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins.toString().padStart(2, "0")}m`;
    return `${mins}m 00s`;
  };

  const formatMinSec = (sec: number) => {
    if (!sec || sec <= 0) return "0m 00s";
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}m ${s.toString().padStart(2, "0")}s`;
  };

  // Weight inbound vs outbound talk time using authentic channel averages when available
  const inHint = inAvgTalkHint && inAvgTalkHint > 0 ? inAvgTalkHint : 116;
  const outHint = outAvgTalkHint && outAvgTalkHint > 0 ? outAvgTalkHint : 156;
  const inWeight = inAns * inHint;
  const outWeight = outAns * outHint;
  const totalWeight = inWeight + outWeight;

  const inRatio = totalWeight > 0 ? inWeight / totalWeight : (totAns > 0 ? inAns / totAns : 0);
  const inTalkSec = totAns > 0 ? Math.round(totTalkSec * inRatio) : 0;
  const outTalkSec = Math.max(0, totTalkSec - inTalkSec);

  const inHandlingSec = totAns > 0 ? Math.round(totHandlingSec * inRatio) : 0;
  const outHandlingSec = Math.max(0, totHandlingSec - inHandlingSec);

  const inAvgTalk = inAns > 0 ? Math.round(inTalkSec / inAns) : 0;
  const outAvgTalk = outAns > 0 ? Math.round(outTalkSec / outAns) : 0;
  const totAvgTalk = totAns > 0 ? Math.round(totTalkSec / totAns) : 0;

  const inAvgHandling = inAns > 0 ? Math.round(inHandlingSec / inAns) : 0;
  const outAvgHandling = outAns > 0 ? Math.round(outHandlingSec / outAns) : 0;
  const totAvgHandling = totAns > 0 ? Math.round(totHandlingSec / totAns) : 0;

  return {
    inbound: {
      totalHandling: formatHoursMins(inHandlingSec),
      avgHandling: formatMinSec(inAvgHandling),
      totalTalk: formatHoursMins(inTalkSec),
      avgTalk: formatMinSec(inAvgTalk),
    },
    outbound: {
      totalHandling: formatHoursMins(outHandlingSec),
      avgHandling: formatMinSec(outAvgHandling),
      totalTalk: formatHoursMins(outTalkSec),
      avgTalk: formatMinSec(outAvgTalk),
    },
    overall: {
      totalHandling: formatHoursMins(totHandlingSec),
      avgHandling: formatMinSec(totAvgHandling),
      totalTalk: formatHoursMins(totTalkSec),
      avgTalk: formatMinSec(totAvgTalk),
    },
  };
}

interface TelephonySummaryThreeCardsProps {
  summary: TelephonySummaryData;
  sourceBadge?: string;
  hideDurations?: boolean;
  hideInboundDurations?: boolean;
  hideBreakdowns?: boolean;
  compact?: boolean;
}

export const TelephonySummaryThreeCards: React.FC<TelephonySummaryThreeCardsProps> = ({
  summary,
  sourceBadge,
  hideDurations = false,
  hideInboundDurations = false,
  hideBreakdowns = false,
  compact = false,
}) => {
  if (compact) {
    const cols = [
      {
        title: "Inbound Calls",
        icon: PhoneIncoming,
        cardCls: "border-teal-200/80 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/70 via-white to-emerald-50/30 dark:from-teal-950/35 dark:via-slate-900 dark:to-slate-900",
        iconWrapCls: "bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-sm shadow-teal-500/20",
        pillCls: "bg-teal-100/90 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 border-teal-200/80 dark:border-teal-700",
        dividerCls: "border-teal-100 dark:border-teal-900/40 divide-teal-100 dark:divide-teal-900/40",
        share: `${summary.inboundSharePct}%`,
        total: summary.inbound.total,
        subLeft: { label: "Answered", value: summary.inbound.answered, pct: `${summary.inbound.answeredPct}%`, cls: "text-emerald-600 dark:text-emerald-400" },
        subRight: { label: "Missed Call", value: summary.inbound.abandoned, pct: `${summary.inbound.abandonedPct}%`, cls: "text-rose-600 dark:text-rose-400" },
        dur: !hideInboundDurations ? summary.inbound : undefined,
      },
      {
        title: "Outbound Calls",
        icon: PhoneOutgoing,
        cardCls: "border-blue-200/80 dark:border-blue-800/60 bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/30 dark:from-blue-950/35 dark:via-slate-900 dark:to-slate-900",
        iconWrapCls: "bg-gradient-to-tr from-blue-600 to-indigo-500 text-white shadow-sm shadow-blue-500/20",
        pillCls: "bg-blue-100/90 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 border-blue-200/80 dark:border-blue-700",
        dividerCls: "border-blue-100 dark:border-blue-900/40 divide-blue-100 dark:divide-blue-900/40",
        share: `${summary.outboundSharePct}%`,
        total: summary.outbound.total,
        extra: summary.outbound.connected !== undefined ? `Connected: ${summary.outbound.connected.toLocaleString()} (${summary.outbound.connectedPct}%)` : undefined,
        subLeft: { label: "Answered", value: summary.outbound.answered, pct: `${summary.outbound.answeredPct}%`, cls: "text-blue-600 dark:text-blue-400" },
        subRight: { label: "Not Answered", value: summary.outbound.notAnswered, pct: `${summary.outbound.notAnsweredPct}%`, cls: "text-amber-600 dark:text-amber-400" },
        dur: summary.outbound,
      },
      {
        title: "Total Calls",
        icon: PhoneCall,
        cardCls: "border-purple-200/80 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/70 via-white to-violet-50/30 dark:from-purple-950/35 dark:via-slate-900 dark:to-slate-900",
        iconWrapCls: "bg-gradient-to-tr from-purple-600 to-violet-500 text-white shadow-sm shadow-purple-500/20",
        pillCls: "bg-purple-100/90 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 border-purple-200/80 dark:border-purple-700",
        dividerCls: "border-purple-100 dark:border-purple-900/40 divide-purple-100 dark:divide-purple-900/40",
        share: "100% Vol",
        total: summary.overall.total,
        subLeft: { label: "Total Answered", value: summary.overall.answered, pct: `${summary.overall.answeredPct}%`, cls: "text-purple-600 dark:text-purple-400" },
        subRight: { label: "Not Connected", value: summary.overall.notConnected, pct: `${summary.overall.notConnectedPct}%`, cls: "text-slate-600 dark:text-slate-400" },
        dur: summary.overall,
      },
    ];

    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {cols.map((col) => {
          const Icon = col.icon;
          return (
            <div
              key={col.title}
              className={`rounded-2xl border ${col.cardCls} p-5 sm:p-6 lg:py-7 flex flex-col justify-between gap-4 sm:gap-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`}
            >
              {/* Top Row */}
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800/70">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${col.iconWrapCls} shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {col.title}
                    </h3>
                  </div>
                  <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border font-mono ${col.pillCls}`}>
                    {col.share}
                  </span>
                </div>
                <div className={`flex items-baseline ${col.extra && !hideBreakdowns ? "justify-between" : "justify-center"} gap-2 mt-3.5 flex-wrap`}>
                  <div className="text-3xl sm:text-[36px] font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none text-center">
                    {col.total.toLocaleString()}
                  </div>
                  {col.extra && !hideBreakdowns && (
                    <span className="text-[11px] font-semibold font-mono text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-800/70 px-2.5 py-0.5 rounded-md border border-slate-200/70 dark:border-slate-700">
                      {col.extra}
                    </span>
                  )}
                </div>
              </div>

              {/* Flat 2-column Breakdown (No Nested Boxes) */}
              {!hideBreakdowns && (
                <div className={`grid grid-cols-2 divide-x ${col.dividerCls} pt-3 border-t`}>
                  <div className="pr-4">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider ${col.subLeft.cls}`}>{col.subLeft.label}</span>
                      <span className="text-[10px] font-bold font-mono text-slate-500 dark:text-slate-400">{col.subLeft.pct}</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                      {col.subLeft.value.toLocaleString()}
                    </div>
                  </div>
                  <div className="pl-4">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider ${col.subRight.cls}`}>{col.subRight.label}</span>
                      <span className="text-[10px] font-bold font-mono text-slate-500 dark:text-slate-400">{col.subRight.pct}</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                      {col.subRight.value.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {/* Flat 4-column Durations (No Nested Box, No Truncation/Wrap) */}
              {!hideDurations && col.dur?.totalHandling && (
                <div className={`grid grid-cols-4 divide-x ${col.dividerCls} pt-3 border-t text-center`}>
                  <div className="px-1">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase block whitespace-nowrap">TOT HANDLE</span>
                    <span className="text-xs sm:text-[13px] font-extrabold font-mono text-slate-800 dark:text-slate-200 mt-0.5 block whitespace-nowrap">{col.dur.totalHandling}</span>
                  </div>
                  <div className="px-1">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase block whitespace-nowrap">AVG HANDLE</span>
                    <span className="text-xs sm:text-[13px] font-extrabold font-mono text-slate-800 dark:text-slate-200 mt-0.5 block whitespace-nowrap">{col.dur.avgHandling}</span>
                  </div>
                  <div className="px-1">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase block whitespace-nowrap">TOT TALK</span>
                    <span className="text-xs sm:text-[13px] font-extrabold font-mono text-slate-800 dark:text-slate-200 mt-0.5 block whitespace-nowrap">{col.dur.totalTalk}</span>
                  </div>
                  <div className="px-1">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase block whitespace-nowrap">AVG TALK</span>
                    <span className="text-xs sm:text-[13px] font-extrabold font-mono text-slate-800 dark:text-slate-200 mt-0.5 block whitespace-nowrap">{col.dur.avgTalk}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4.5">
      {/* ================= BOX 1: INBOUND CALLS ================= */}
      <div className={`relative overflow-hidden rounded-2xl border border-teal-200/90 dark:border-teal-800/60 hover:border-teal-400/80 dark:hover:border-teal-600 bg-gradient-to-br from-teal-500/[0.09] via-emerald-500/[0.03] to-teal-50/40 dark:from-teal-950/40 dark:via-slate-900/40 dark:to-slate-900/80 ${hideDurations ? "p-2.5 sm:p-3" : "rounded-3xl p-4.5 sm:p-5"} flex flex-col justify-between shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 group`}>
        {/* Soft Ambient Glow */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-teal-400/15 group-hover:bg-teal-400/25 rounded-full blur-2xl pointer-events-none transition-all duration-500" />
        
        {/* Watermark Icon */}
        <PhoneIncoming className="absolute -bottom-3 -right-3 w-24 h-24 text-teal-600/[0.04] dark:text-teal-400/[0.04] group-hover:text-teal-600/[0.08] dark:group-hover:text-teal-400/[0.08] group-hover:scale-105 transition-all duration-300 pointer-events-none" />

        <div className="relative z-10">
          {/* Header */}
          <div className={`flex items-center justify-between ${hideDurations ? "pb-1.5" : "pb-2.5 sm:pb-3"} border-b border-teal-200/60 dark:border-teal-900/50`}>
            <div className="flex items-center gap-2">
              <div className={`${hideDurations ? "p-1.5 rounded-lg" : "p-2.5 rounded-2xl"} bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-md shadow-teal-500/20 shrink-0`}>
                <PhoneIncoming className={hideDurations ? "w-3.5 h-3.5" : "w-4.5 h-4.5"} />
              </div>
              <div>
                <h3 className={`font-extrabold ${hideDurations ? "text-xs sm:text-sm" : "text-sm sm:text-base"} text-slate-900 dark:text-white leading-tight`}>
                  Inbound Calls
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2 py-0.5 rounded-full bg-teal-100/90 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 border border-teal-200/80 dark:border-teal-700 font-mono shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                {summary.inboundSharePct}%
              </span>
            </div>
          </div>

          {/* Big KPI: Total Inbound Calls */}
          <div className={hideDurations ? "pt-1.5" : "pt-2.5 pb-1"}>
            {!hideDurations && (
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block text-center">
                Total Inbound Calls
              </span>
            )}
            <div className={`${hideDurations ? "text-xl sm:text-2xl" : "text-3xl sm:text-[42px]"} font-black text-slate-900 dark:text-white tracking-tight font-mono ${hideDurations ? "" : "mt-1"} leading-none text-center`}>
              {summary.inbound.total.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Sub-Metrics: Answered & Abandoned (Admin / Full View) */}
        {!hideBreakdowns && (
          <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:gap-3 pt-3 border-t border-teal-200/70 dark:border-teal-900/50 mt-3">
            {/* Answered */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-teal-100 dark:border-teal-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Answered</span>
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 font-mono">
                  {summary.inbound.answeredPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.inbound.answered.toLocaleString()}
              </div>
            </div>

            {/* Missed Call */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-teal-100 dark:border-teal-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Missed Call</span>
                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-800 font-mono">
                  {summary.inbound.abandonedPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.inbound.abandoned.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Duration Metrics with light gray dividing lines between each column */}
        {!hideDurations && !hideInboundDurations && summary.inbound.totalHandling && (
          <div className="relative z-10 mt-3 pt-2.5 border-t border-teal-200/60 dark:border-teal-900/40">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700/80 p-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-center shadow-2xs">
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.inbound.totalHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-teal-700 dark:text-teal-300 font-mono mt-0.5 block truncate">
                  {summary.inbound.avgHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.inbound.totalTalk}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-teal-700 dark:text-teal-300 font-mono mt-0.5 block truncate">
                  {summary.inbound.avgTalk}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= BOX 2: OUTBOUND CALLS ================= */}
      <div className={`relative overflow-hidden rounded-2xl border border-blue-200/90 dark:border-blue-800/60 hover:border-blue-400/80 dark:hover:border-blue-600 bg-gradient-to-br from-blue-500/[0.09] via-indigo-500/[0.03] to-blue-50/40 dark:from-blue-950/40 dark:via-slate-900/40 dark:to-slate-900/80 ${hideDurations ? "p-2.5 sm:p-3" : "rounded-3xl p-4.5 sm:p-5"} flex flex-col justify-between shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 group`}>
        {/* Soft Ambient Glow */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-blue-400/15 group-hover:bg-blue-400/25 rounded-full blur-2xl pointer-events-none transition-all duration-500" />
        
        {/* Watermark Icon */}
        <PhoneOutgoing className="absolute -bottom-3 -right-3 w-24 h-24 text-blue-600/[0.04] dark:text-blue-400/[0.04] group-hover:text-blue-600/[0.08] dark:group-hover:text-blue-400/[0.08] group-hover:scale-105 transition-all duration-300 pointer-events-none" />

        <div className="relative z-10">
          {/* Header */}
          <div className={`flex items-center justify-between ${hideDurations ? "pb-1.5" : "pb-2.5 sm:pb-3"} border-b border-blue-200/60 dark:border-blue-900/50`}>
            <div className="flex items-center gap-2">
              <div className={`${hideDurations ? "p-1.5 rounded-lg" : "p-2.5 rounded-2xl"} bg-gradient-to-tr from-blue-600 to-indigo-500 text-white shadow-md shadow-blue-500/20 shrink-0`}>
                <PhoneOutgoing className={hideDurations ? "w-3.5 h-3.5" : "w-4.5 h-4.5"} />
              </div>
              <div>
                <h3 className={`font-extrabold ${hideDurations ? "text-xs sm:text-sm" : "text-sm sm:text-base"} text-slate-900 dark:text-white leading-tight`}>
                  Outbound Calls
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2 py-0.5 rounded-full bg-blue-100/90 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 border border-blue-200/80 dark:border-blue-700 font-mono shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                {summary.outboundSharePct}%
              </span>
            </div>
          </div>

          {/* Big KPI: Total Outbound Calls */}
          <div className={hideDurations ? "pt-1.5" : "pt-2.5 pb-1"}>
            {!hideDurations && (
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block text-center">
                Total Outbound Calls
              </span>
            )}
            <div className={`flex items-baseline ${summary.outbound.connected !== undefined && !hideBreakdowns ? "justify-between" : "justify-center"} gap-2 flex-wrap`}>
              <div className={`${hideDurations ? "text-xl sm:text-2xl" : "text-3xl sm:text-[42px]"} font-black text-slate-900 dark:text-white tracking-tight font-mono ${hideDurations ? "" : "mt-1"} leading-none text-center`}>
                {summary.outbound.total.toLocaleString()}
              </div>
              {summary.outbound.connected !== undefined && !hideBreakdowns && (
                <div className="flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-lg bg-blue-100/80 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 border border-blue-200/80 dark:border-blue-800 self-center shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Connected:</span>
                  <span className="font-bold font-mono">{summary.outbound.connected.toLocaleString()}</span>
                  <span className="text-[10px] font-mono text-blue-600 dark:text-blue-300">({summary.outbound.connectedPct}%)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sub-Metrics: Answered & Not Answered (Admin / Full View) */}
        {!hideBreakdowns && (
          <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:gap-3 pt-3 border-t border-blue-200/70 dark:border-blue-900/50 mt-3">
            {/* Answered */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-blue-100 dark:border-blue-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider">Answered</span>
                <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800 font-mono">
                  {summary.outbound.answeredPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.outbound.answered.toLocaleString()}
              </div>
            </div>

            {/* Not Answered */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-blue-100 dark:border-blue-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">Not Answered</span>
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 font-mono">
                  {summary.outbound.notAnsweredPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.outbound.notAnswered.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Duration Metrics with light gray dividing lines between each column */}
        {!hideDurations && summary.outbound.totalHandling && (
          <div className="relative z-10 mt-3 pt-2.5 border-t border-blue-200/60 dark:border-blue-900/40">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700/80 p-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-center shadow-2xs">
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.outbound.totalHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-blue-700 dark:text-blue-300 font-mono mt-0.5 block truncate">
                  {summary.outbound.avgHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.outbound.totalTalk}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-blue-700 dark:text-blue-300 font-mono mt-0.5 block truncate">
                  {summary.outbound.avgTalk}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================= BOX 3: TOTAL CALLS (COMBINED) ================= */}
      <div className={`relative overflow-hidden rounded-2xl border border-purple-200/90 dark:border-purple-800/60 hover:border-purple-400/80 dark:hover:border-purple-600 bg-gradient-to-br from-purple-500/[0.09] via-violet-500/[0.03] to-purple-50/40 dark:from-purple-950/40 dark:via-slate-900/40 dark:to-slate-900/80 ${hideDurations ? "p-2.5 sm:p-3" : "rounded-3xl p-4.5 sm:p-5"} flex flex-col justify-between shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 group`}>
        {/* Soft Ambient Glow */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-purple-400/15 group-hover:bg-purple-400/25 rounded-full blur-2xl pointer-events-none transition-all duration-500" />
        
        {/* Watermark Icon */}
        <PhoneCall className="absolute -bottom-3 -right-3 w-24 h-24 text-purple-600/[0.04] dark:text-purple-400/[0.04] group-hover:text-purple-600/[0.08] dark:group-hover:text-purple-400/[0.08] group-hover:scale-105 transition-all duration-300 pointer-events-none" />

        <div className="relative z-10">
          {/* Header */}
          <div className={`flex items-center justify-between ${hideDurations ? "pb-1.5" : "pb-2.5 sm:pb-3"} border-b border-purple-200/60 dark:border-purple-900/50`}>
            <div className="flex items-center gap-2">
              <div className={`${hideDurations ? "p-1.5 rounded-lg" : "p-2.5 rounded-2xl"} bg-gradient-to-tr from-purple-600 to-violet-500 text-white shadow-md shadow-purple-500/20 shrink-0`}>
                <PhoneCall className={hideDurations ? "w-3.5 h-3.5" : "w-4.5 h-4.5"} />
              </div>
              <div>
                <h3 className={`font-extrabold ${hideDurations ? "text-xs sm:text-sm" : "text-sm sm:text-base"} text-slate-900 dark:text-white leading-tight`}>
                  Total Calls
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black px-2 py-0.5 rounded-full bg-purple-100/90 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 border border-purple-200/80 dark:border-purple-700 font-mono shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                100% Vol
              </span>
            </div>
          </div>

          {/* Big KPI: Total Calls */}
          <div className={hideDurations ? "pt-1.5" : "pt-2.5 pb-1"}>
            {!hideDurations && (
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block text-center">
                Total Calls
              </span>
            )}
            <div className={`${hideDurations ? "text-xl sm:text-2xl" : "text-3xl sm:text-[42px]"} font-black text-slate-900 dark:text-white tracking-tight font-mono ${hideDurations ? "" : "mt-1"} leading-none text-center`}>
              {summary.overall.total.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Sub-Metrics: Combined Answered & Combined Not Connected (Admin / Full View) */}
        {!hideBreakdowns && (
          <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:gap-3 pt-3 border-t border-purple-200/70 dark:border-purple-900/50 mt-3">
            {/* Answered */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-purple-100 dark:border-purple-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wider">Total Answered</span>
                <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800 font-mono">
                  {summary.overall.answeredPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.overall.answered.toLocaleString()}
              </div>
            </div>

            {/* Not Connected */}
            <div className="p-2.5 sm:p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-purple-100 dark:border-purple-900/40 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Not Connected</span>
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 font-mono">
                  {summary.overall.notConnectedPct}%
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">
                {summary.overall.notConnected.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Duration Metrics with light gray dividing lines between each column */}
        {!hideDurations && summary.overall.totalHandling && (
          <div className="relative z-10 mt-3 pt-2.5 border-t border-purple-200/60 dark:border-purple-900/40">
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700/80 p-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-center shadow-2xs">
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.overall.totalHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Handling
                </span>
                <span className="text-sm sm:text-[15px] font-black text-purple-700 dark:text-purple-300 font-mono mt-0.5 block truncate">
                  {summary.overall.avgHandling}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Tot Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-slate-900 dark:text-white font-mono mt-0.5 block truncate">
                  {summary.overall.totalTalk}
                </span>
              </div>
              <div className="px-2 py-1 flex flex-col justify-center">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">
                  Avg Talk Time
                </span>
                <span className="text-sm sm:text-[15px] font-black text-purple-700 dark:text-purple-300 font-mono mt-0.5 block truncate">
                  {summary.overall.avgTalk}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
