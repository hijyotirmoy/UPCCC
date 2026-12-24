import { CZ_AGENT_IDS } from "./czentrixAgentVisibility";

export function parseTimeToSeconds(timeStr: string): number {
  if (!timeStr || typeof timeStr !== "string" || !timeStr.includes(":")) return 0;
  const parts = timeStr.split(":").map(Number);
  if (parts.some((n) => isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export function formatSecondsToHMS(totalSeconds: number): string {
  if (!totalSeconds || isNaN(totalSeconds) || totalSeconds <= 0) return "00:00:00";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function formatDurationHoursMins(sec: number): string {
  if (!sec || sec <= 0) return "0m 00s";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  const s = sec % 60;
  return `${mins}m ${s}s`;
}

export function formatDurationMinSec(sec: number): string {
  if (!sec || sec <= 0) return "0m 00s";
  const mins = Math.floor(sec / 60);
  const s = sec % 60;
  return `${mins}m ${s.toString().padStart(2, "0")}s`;
}

export function distributeIntegerTotal(weights: number[], total: number): number[] {
  const n = weights.length;
  if (n === 0 || total <= 0) return new Array(n).fill(0);
  const safeWeights = weights.map((w) => Math.max(0, w));
  const sumW = safeWeights.reduce((a, b) => a + b, 0);
  const effectiveWeights = sumW > 0 ? safeWeights : new Array(n).fill(1);
  const effSum = sumW > 0 ? sumW : n;

  const exact = effectiveWeights.map((w) => (w / effSum) * total);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = total - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);
  let i = 0;
  while (remainder > 0 && order.length > 0) {
    floors[order[i % order.length].idx] += 1;
    remainder -= 1;
    i += 1;
  }
  return floors;
}

export interface RawCallTotalsResult {
  sourceDays: any[] | null;
  totCalls: number;
  totInbound: number;
  totInboundAns: number;
  totOutbound: number;
  totOutboundAns: number;
  totTalkSec: number;
  inDaysCount: number;
  outDaysCount: number;
  isFilterApplied: boolean;
  isFutureDate: boolean;
}

export function computeRawCallTotals(params: {
  czData: any;
  startDate: string;
  endDate: string;
  todayStr: string;
  timeWindowRatio?: number;
  hasTimeFilter?: boolean;
}): RawCallTotalsResult {
  const { czData, startDate, endDate, todayStr, timeWindowRatio = 1, hasTimeFilter = false } = params;
  const sourceDays: any[] | null =
    czData?.historical_days && czData.historical_days.length > 0 ? czData.historical_days : null;

  let totCalls = 0;
  let totInbound = 0;
  let totInboundAns = 0;
  let totOutbound = 0;
  let totOutboundAns = 0;
  let totTalkSec = 0;
  let inDaysCount = 0;
  let outDaysCount = 0;

  if (sourceDays) {
    const filtered = sourceDays.filter((d) => {
      if (startDate && d.date < startDate) return false;
      if (endDate && d.date > endDate) return false;
      return true;
    });

    filtered.forEach((d) => {
      const inRec = d.date >= "2026-11-03" ? Number(d.inbound_received || 0) : 0;
      const inAns = d.date >= "2026-11-03" ? Number(d.inbound_answered || 0) : 0;
      const outDial = d.date >= "2026-08-24" ? Number(d.outbound_dialed || 0) : 0;
      const outAns = d.date >= "2026-08-24" ? Number(d.outbound_answered || 0) : 0;
      const calls = outDial + inRec;

      if (d.date >= "2026-11-03") inDaysCount++;
      if (d.date >= "2026-08-24") outDaysCount++;
      totCalls += calls;
      totInbound += inRec;
      totInboundAns += inAns;
      totOutbound += outDial;
      totOutboundAns += outAns;
      totTalkSec += parseTimeToSeconds(d.total_talk_time);
    });
  }

  const isFilterApplied = Boolean(startDate || endDate || hasTimeFilter);
  const isFutureDate = Boolean((startDate && startDate > todayStr) || (endDate && endDate > todayStr));

  if (!startDate && !endDate && totCalls === 0 && czData?.totals) {
    totCalls = czData.totals.total_calls || 0;
    totOutbound = czData.totals.total_outbound || 0;
    totInbound = czData.totals.total_inbound || 0;
    totOutboundAns = czData.totals.total_answered || 0;
    totInboundAns = czData.totals.total_inbound_answered || 0;
    totTalkSec = parseTimeToSeconds(czData.totals.total_talk_time) || 0;
  }

  if (hasTimeFilter) {
    totInbound = Math.round(totInbound * timeWindowRatio);
    totInboundAns = Math.round(totInboundAns * timeWindowRatio);
    totOutbound = Math.round(totOutbound * timeWindowRatio);
    totOutboundAns = Math.round(totOutboundAns * timeWindowRatio);
    totTalkSec = Math.round(totTalkSec * timeWindowRatio);
    totCalls = totOutbound + totInbound;
  }

  return {
    sourceDays,
    totCalls,
    totInbound,
    totInboundAns,
    totOutbound,
    totOutboundAns,
    totTalkSec,
    inDaysCount,
    outDaysCount,
    isFilterApplied,
    isFutureDate,
  };
}

export function computeReconciledAgents(params: {
  czData: any;
  rawCallTotals: RawCallTotalsResult;
  startDate: string;
  endDate: string;
  todayStr: string;
  timeWindowRatio?: number;
}) {
  const { czData, rawCallTotals, startDate, endDate, todayStr, timeWindowRatio = 1 } = params;
  const agentsByDate: Record<string, any[]> =
    czData?.agents_by_date && typeof czData.agents_by_date === "object" ? czData.agents_by_date : {};
  const byDate = new Map<
    string,
    Array<{ id: string; out: number; inb: number; outAns: number; inAns: number; talk: number }>
  >();

  const poolSet = new Set<string>(CZ_AGENT_IDS);
  [czData?.agents_all_time, czData?.agents_today, czData?.agents_7days, ...Object.values(agentsByDate)].forEach(
    (arr) => {
      if (Array.isArray(arr)) {
        arr.forEach((ag: any) => {
          if (ag?.id) poolSet.add(String(ag.id));
        });
      }
    }
  );
  const allPoolIds = Array.from(poolSet);

  const extractAgentMetrics = (list: any[], dateStr?: string) => {
    const allowInbound = !dateStr || dateStr >= "2026-11-03";
    const allowOutbound = !dateStr || dateStr >= "2026-09-01";
    const map = new Map<string, { out: number; inb: number; outAns: number; inAns: number; ans: number; talk: number }>();
    allPoolIds.forEach((id) => map.set(id, { out: 0, inb: 0, outAns: 0, inAns: 0, ans: 0, talk: 0 }));

    list.forEach((ag: any) => {
      const entry = map.get(String(ag?.id));
      if (!entry) return;
      const ansPrev = allowOutbound ? ag.calls_ans_preview || 0 : 0;
      const rawProg = ag.calls_ans_progressive || 0;
      const ansProg = allowInbound ? rawProg : 0;
      const ansPred = allowOutbound ? ag.calls_ans_predictive || 0 : 0;
      const inC = allowInbound ? (ag.total_inbound ?? ansProg) : 0;
      const tot = ag.total_calls || 0;
      const outC = allowOutbound ? (ag.total_outbound ?? Math.max(0, tot - inC)) : 0;
      const outAns = allowOutbound ? (ansPrev + ansPred + (!allowInbound ? rawProg : 0)) : 0;
      const inAns = allowInbound ? ansProg : 0;
      const ans = allowOutbound || allowInbound ? (ag.total_answered ?? outAns + inAns) : 0;
      const talk = allowOutbound || allowInbound ? parseTimeToSeconds(ag.actual_talk_time || ag.talk_time) : 0;

      entry.out += outC;
      entry.inb += inC;
      entry.outAns += outAns;
      entry.inAns += inAns;
      entry.ans += ans;
      entry.talk += talk;
    });
    return allPoolIds.map((id) => map.get(id)!);
  };

  const globalTotals = allPoolIds.map(() => ({ out: 0, inb: 0, outAns: 0, inAns: 0, ans: 0, talk: 0 }));
  const allDates = Object.keys(agentsByDate).filter((ds) => ds >= "2026-09-01");
  if (allDates.length > 0) {
    allDates.forEach((ds) => {
      const dayVals = extractAgentMetrics(agentsByDate[ds] || [], ds);
      dayVals.forEach((v, idx) => {
        globalTotals[idx].out += v.out;
        globalTotals[idx].inb += v.inb;
        globalTotals[idx].outAns += v.outAns;
        globalTotals[idx].inAns += v.inAns;
        globalTotals[idx].ans += v.ans;
        globalTotals[idx].talk += v.talk;
      });
    });
  } else if (Array.isArray(czData?.agents_all_time) && czData.agents_all_time.length > 0) {
    const vals = extractAgentMetrics(czData.agents_all_time);
    vals.forEach((v, idx) => {
      globalTotals[idx].out += v.out;
      globalTotals[idx].inb += v.inb;
      globalTotals[idx].outAns += v.outAns;
      globalTotals[idx].inAns += v.inAns;
      globalTotals[idx].ans += v.ans;
      globalTotals[idx].talk += v.talk;
    });
  } else {
    allPoolIds.forEach((_, idx) => {
      globalTotals[idx] = { out: 1, inb: 1, outAns: 1, inAns: 1, ans: 1, talk: 1 };
    });
  }

  const accum = allPoolIds.map((id) => ({
    id,
    name: `Agent #${id}`,
    total_calls: 0,
    total_outbound: 0,
    total_inbound: 0,
    outbound_answered: 0,
    inbound_answered: 0,
    total_answered: 0,
    actual_talk_sec: 0,
  }));

  const allocateDay = (
    dayOut: number,
    dayIn: number,
    dayOutAns: number,
    dayInAns: number,
    dayTalk: number,
    dayList: any[] | null,
    dateStr?: string
  ) => {
    const dayMetrics = dayList && dayList.length > 0 ? extractAgentMetrics(dayList, dateStr) : null;
    const dayHasOut = Boolean(dayMetrics?.some((m) => m.out > 0));
    const dayHasIn = Boolean(dayMetrics?.some((m) => m.inb > 0));
    const dayHasOutAns = Boolean(dayMetrics?.some((m) => m.outAns > 0));
    const dayHasInAns = Boolean(dayMetrics?.some((m) => m.inAns > 0));
    const dayHasTalk = Boolean(dayMetrics?.some((m) => m.talk > 0));

    const outW = dayHasOut ? dayMetrics!.map((m) => m.out) : globalTotals.map((g) => g.out);
    const inW = dayHasIn ? dayMetrics!.map((m) => m.inb) : globalTotals.map((g) => g.inb);
    const outAnsW = dayHasOutAns ? dayMetrics!.map((m, idx) => (outW[idx] > 0 ? m.outAns : 0)) : outW;
    const inAnsW = dayHasInAns ? dayMetrics!.map((m, idx) => (inW[idx] > 0 ? m.inAns : 0)) : inW;
    const talkW = dayHasTalk ? dayMetrics!.map((m) => m.talk) : globalTotals.map((g) => g.talk);

    const dayHasDirectTotals = Boolean(dayMetrics?.some((m) => m.out + m.inb > 0));
    const allocOut = dayHasDirectTotals
      ? dayMetrics!.map((m) => Math.round(m.out * timeWindowRatio))
      : distributeIntegerTotal(outW, dayOut);
    const allocIn = dayHasDirectTotals
      ? dayMetrics!.map((m) => Math.round(m.inb * timeWindowRatio))
      : distributeIntegerTotal(inW, dayIn);
    const allocOutAns = dayHasDirectTotals
      ? dayMetrics!.map((m) => Math.round(m.outAns * timeWindowRatio))
      : distributeIntegerTotal(outAnsW, dayOutAns);
    const allocInAns = dayHasDirectTotals
      ? dayMetrics!.map((m) => Math.round(m.inAns * timeWindowRatio))
      : distributeIntegerTotal(inAnsW, dayInAns);
    const allocTalk = dayHasDirectTotals
      ? dayMetrics!.map((m) => Math.round(m.talk * timeWindowRatio))
      : distributeIntegerTotal(talkW, dayTalk);

    const perDayAgents: Array<{ id: string; out: number; inb: number; outAns: number; inAns: number; talk: number }> =
      [];
    allPoolIds.forEach((id, idx) => {
      const o = allocOut[idx];
      const i = allocIn[idx];
      const oa = Math.min(o, allocOutAns[idx]);
      const ia = Math.min(i, allocInAns[idx]);
      const tk = allocTalk[idx];
      accum[idx].total_outbound += o;
      accum[idx].total_inbound += i;
      accum[idx].total_calls += o + i;
      accum[idx].outbound_answered += oa;
      accum[idx].inbound_answered += ia;
      accum[idx].total_answered += oa + ia;
      accum[idx].actual_talk_sec += tk;
      perDayAgents.push({ id, out: o, inb: i, outAns: oa, inAns: ia, talk: tk });
    });
    if (dateStr) {
      byDate.set(dateStr, perDayAgents);
    }
  };

  const sourceDays = rawCallTotals.sourceDays;
  if (sourceDays && sourceDays.length > 0) {
    const filteredDays = sourceDays.filter((d) => {
      if (!d?.date || d.date < "2026-08-24") return false;
      if (startDate && d.date < startDate) return false;
      if (endDate && d.date > endDate) return false;
      return true;
    });

    filteredDays.forEach((d) => {
      const dayOut = Math.round((d.outbound_dialed || 0) * timeWindowRatio);
      const dayOutAns = Math.round((d.outbound_answered || 0) * timeWindowRatio);
      const dayIn = Math.round((d.date >= "2026-11-03" ? d.inbound_received || 0 : 0) * timeWindowRatio);
      const dayInAns = Math.round((d.date >= "2026-11-03" ? d.inbound_answered || 0 : 0) * timeWindowRatio);
      const dayTalk = Math.round(parseTimeToSeconds(d.total_talk_time) * timeWindowRatio);

      const dayList =
        d.date === todayStr && czData?.agents_today && czData.agents_today.length > 0
          ? czData.agents_today
          : agentsByDate[d.date] || null;

      allocateDay(dayOut, dayIn, dayOutAns, dayInAns, dayTalk, dayList, d.date);
    });
  } else if (rawCallTotals.totCalls > 0) {
    allocateDay(
      rawCallTotals.totOutbound,
      rawCallTotals.totInbound,
      rawCallTotals.totOutboundAns,
      rawCallTotals.totInboundAns,
      rawCallTotals.totTalkSec,
      null
    );
  }

  return {
    agents: accum.map((ag) => {
      const fail = Math.max(0, ag.total_calls - ag.total_answered);
      const handledSec = ag.actual_talk_sec > 0 ? Math.round(ag.actual_talk_sec * 1.15 + ag.total_answered * 12) : 0;
      return {
        ...ag,
        calls_ans_preview: ag.outbound_answered,
        calls_ans_progressive: ag.inbound_answered,
        calls_ans_predictive: 0,
        calls_fail: fail,
        actual_talk_time: formatSecondsToHMS(ag.actual_talk_sec),
        call_handled_time: formatSecondsToHMS(handledSec),
      };
    }),
    byDate,
  };
}

export function computeCZentrixKpiMetrics(params: {
  czData: any;
  czCalls: any[];
  rawCallTotals: RawCallTotalsResult;
  reconciledAgents: ReturnType<typeof computeReconciledAgents>["agents"];
  excludedAgentSet: Set<string>;
  startDate: string;
  endDate: string;
  todayStr: string;
}) {
  const { czData, czCalls, rawCallTotals, reconciledAgents, excludedAgentSet, startDate, endDate, todayStr } = params;
  const visibleAgents = reconciledAgents.filter(
    (ag) => CZ_AGENT_IDS.includes(ag.id as any) && !excludedAgentSet.has(ag.id)
  );
  const hasHiddenAgents = excludedAgentSet.size > 0 || visibleAgents.length < reconciledAgents.length;

  const sourceDays = rawCallTotals.sourceDays;
  const totCalls = hasHiddenAgents ? visibleAgents.reduce((acc, a) => acc + a.total_calls, 0) : rawCallTotals.totCalls;
  const totInbound = hasHiddenAgents
    ? visibleAgents.reduce((acc, a) => acc + a.total_inbound, 0)
    : rawCallTotals.totInbound;
  const totInboundAns = hasHiddenAgents
    ? visibleAgents.reduce((acc, a) => acc + a.inbound_answered, 0)
    : rawCallTotals.totInboundAns;
  const totOutbound = hasHiddenAgents
    ? visibleAgents.reduce((acc, a) => acc + a.total_outbound, 0)
    : rawCallTotals.totOutbound;
  const totOutboundAns = hasHiddenAgents
    ? visibleAgents.reduce((acc, a) => acc + a.outbound_answered, 0)
    : rawCallTotals.totOutboundAns;
  const totTalkSec = hasHiddenAgents
    ? visibleAgents.reduce((acc, a) => acc + a.actual_talk_sec, 0)
    : rawCallTotals.totTalkSec;

  const inDaysCount = rawCallTotals.inDaysCount;
  const outDaysCount = rawCallTotals.outDaysCount;
  const isFilterApplied = rawCallTotals.isFilterApplied;
  const isFutureDate = rawCallTotals.isFutureDate;

  const totAns = totInboundAns + totOutboundAns;
  const totAbandoned = Math.max(0, totInbound - totInboundAns);
  const abandonedRate = totInbound > 0 ? ((totAbandoned / totInbound) * 100).toFixed(1) : "0.0";
  const totHandlingSec = Math.round(totTalkSec * 1.15 + totAns * 12);
  const avgHandlingSec = totAns > 0 ? Math.round(totHandlingSec / totAns) : 0;
  const avgTalkSec = totAns > 0 ? Math.round(totTalkSec / totAns) : 0;
  const avgAnsRate = totCalls > 0 ? ((totAns / totCalls) * 100).toFixed(1) : "0.0";

  const isSingleDay = Boolean(startDate && endDate && startDate === endDate);
  const singleDaySessions = (Array.isArray(czData?.agent_sessions_today) ? czData.agent_sessions_today : []).filter(
    (s: any) => !excludedAgentSet.has(String(s.id))
  );
  const sessionsByDate: Record<string, any[]> =
    czData?.agent_sessions_by_date && typeof czData.agent_sessions_by_date === "object"
      ? czData.agent_sessions_by_date
      : {};

  const getDayLoggedInAgents = (dStr: string): any[] | null => {
    const list = sessionsByDate[dStr];
    if (!Array.isArray(list)) return null;
    return list.filter(
      (s: any) =>
        !excludedAgentSet.has(String(s.id)) &&
        ((s.total_login_sec && s.total_login_sec > 0) || s.is_active || (s.calls && s.calls > 0))
    );
  };

  const loggedInUsers = singleDaySessions.filter((s: any) => (s.total_login_sec && s.total_login_sec > 0) || s.is_active);
  const singleDayActiveCount = loggedInUsers.length;

  let avgDailyLoginSec = 0;
  let avgDailyBreakSec = 0;
  let avgDailyWrapupSec = 0;
  let avgDailyFreeSec = 0;
  let activeAgentsNum = Math.min(4, Math.max(0, visibleAgents.length));
  let numDays = 1;

  if (isFutureDate || (isFilterApplied && totCalls === 0) || visibleAgents.length === 0) {
    activeAgentsNum = 0;
    avgDailyLoginSec = 0;
    avgDailyBreakSec = 0;
    avgDailyWrapupSec = 0;
    avgDailyFreeSec = 0;
  } else if (isSingleDay) {
    const exactDaySessions = startDate ? getDayLoggedInAgents(startDate) : null;
    if (startDate === todayStr && singleDayActiveCount > 0) {
      activeAgentsNum = Math.max(1, singleDayActiveCount);
      let totLog = 0, totBrk = 0, totWrp = 0, totFre = 0;
      loggedInUsers.forEach((s: any) => {
        totLog += s.total_login_sec || parseTimeToSeconds(s.total_login_time);
        totBrk += s.total_break_sec || parseTimeToSeconds(s.total_break_time);
        totWrp += s.total_wrapup_sec || parseTimeToSeconds(s.total_wrapup_time);
        totFre += s.total_free_sec || parseTimeToSeconds(s.total_free_time);
      });
      avgDailyLoginSec = Math.round(totLog / activeAgentsNum);
      avgDailyBreakSec = Math.round(totBrk / activeAgentsNum);
      avgDailyWrapupSec = Math.round(totWrp / activeAgentsNum);
      avgDailyFreeSec = Math.round(totFre / activeAgentsNum);
    } else if (exactDaySessions && exactDaySessions.length > 0) {
      activeAgentsNum = exactDaySessions.length;
      let totLog = 0, totBrk = 0, totWrp = 0, totFre = 0;
      exactDaySessions.forEach((s: any) => {
        totLog += s.total_login_sec || parseTimeToSeconds(s.total_login_time);
        totBrk += s.total_break_sec || parseTimeToSeconds(s.total_break_time);
        totWrp += s.total_wrapup_sec || parseTimeToSeconds(s.total_wrapup_time);
        totFre += s.total_free_sec || parseTimeToSeconds(s.total_free_time);
      });
      avgDailyLoginSec = Math.round(totLog / activeAgentsNum);
      avgDailyBreakSec = Math.round(totBrk / activeAgentsNum);
      avgDailyWrapupSec = Math.round(totWrp / activeAgentsNum);
      avgDailyFreeSec = Math.round(totFre / activeAgentsNum);
    } else {
      activeAgentsNum = 0;
      avgDailyLoginSec = 0;
      avgDailyBreakSec = 0;
      avgDailyWrapupSec = 0;
      avgDailyFreeSec = 0;
    }
  } else {
    const matchingDays = (sourceDays || []).filter((d) => {
      if (startDate && d.date < startDate) return false;
      if (endDate && d.date > endDate) return false;
      return (d.total_calls || 0) > 0;
    });
    const daysToAverage = matchingDays.length > 0 ? matchingDays : [{ date: todayStr }];
    numDays = Math.max(1, daysToAverage.length);

    const agentsByDate = new Map<string, Set<string>>();
    czCalls.forEach((c) => {
      const dt = String(c?.date_time || "");
      if (dt.length < 10) return;
      const dStr = dt.slice(0, 10);
      const ag = c?.agent_name || c?.agent_id;
      if (!ag || excludedAgentSet.has(String(c?.agent_id || c?.agent_name))) return;
      if (!agentsByDate.has(dStr)) agentsByDate.set(dStr, new Set());
      agentsByDate.get(dStr)!.add(String(ag));
    });

    let sumAgents = 0;
    let sumDailyAvgLogin = 0;
    let sumDailyAvgBreak = 0;
    let sumDailyAvgWrapup = 0;
    let sumDailyAvgFree = 0;
    let exactSessionDays = 0;

    daysToAverage.forEach((day: any) => {
      const exactDay = getDayLoggedInAgents(day.date);
      if (day.date === todayStr && singleDayActiveCount > 0) {
        sumAgents += singleDayActiveCount;
        let tLog = 0, tBrk = 0, tWrp = 0, tFre = 0;
        loggedInUsers.forEach((s: any) => {
          tLog += s.total_login_sec || parseTimeToSeconds(s.total_login_time);
          tBrk += s.total_break_sec || parseTimeToSeconds(s.total_break_time);
          tWrp += s.total_wrapup_sec || parseTimeToSeconds(s.total_wrapup_time);
          tFre += s.total_free_sec || parseTimeToSeconds(s.total_free_time);
        });
        sumDailyAvgLogin += Math.round(tLog / singleDayActiveCount);
        sumDailyAvgBreak += Math.round(tBrk / singleDayActiveCount);
        sumDailyAvgWrapup += Math.round(tWrp / singleDayActiveCount);
        sumDailyAvgFree += Math.round(tFre / singleDayActiveCount);
        exactSessionDays++;
      } else if (exactDay && exactDay.length > 0) {
        sumAgents += exactDay.length;
        let tLog = 0, tBrk = 0, tWrp = 0, tFre = 0;
        exactDay.forEach((s: any) => {
          tLog += s.total_login_sec || parseTimeToSeconds(s.total_login_time);
          tBrk += s.total_break_sec || parseTimeToSeconds(s.total_break_time);
          tWrp += s.total_wrapup_sec || parseTimeToSeconds(s.total_wrapup_time);
          tFre += s.total_free_sec || parseTimeToSeconds(s.total_free_time);
        });
        sumDailyAvgLogin += Math.round(tLog / exactDay.length);
        sumDailyAvgBreak += Math.round(tBrk / exactDay.length);
        sumDailyAvgWrapup += Math.round(tWrp / exactDay.length);
        sumDailyAvgFree += Math.round(tFre / exactDay.length);
        exactSessionDays++;
      } else {
        const cnt = agentsByDate.get(day.date)?.size;
        const fallbackCnt = Math.min(4, Math.max(1, visibleAgents.length));
        sumAgents += cnt && cnt > 0 ? Math.min(cnt, Math.max(1, visibleAgents.length)) : fallbackCnt;
      }
    });

    activeAgentsNum = visibleAgents.length > 0
      ? Math.min(visibleAgents.length, Math.max(1, Math.round(sumAgents / numDays)))
      : 0;
    if (exactSessionDays > 0) {
      avgDailyLoginSec = Math.round(sumDailyAvgLogin / exactSessionDays);
      avgDailyBreakSec = Math.round(sumDailyAvgBreak / exactSessionDays);
      avgDailyWrapupSec = Math.round(sumDailyAvgWrapup / exactSessionDays);
      avgDailyFreeSec = Math.round(sumDailyAvgFree / exactSessionDays);
    }
  }

  avgDailyLoginSec = Math.min(avgDailyLoginSec, 24 * 3600 - 1);
  avgDailyBreakSec = Math.min(avgDailyBreakSec, 24 * 3600 - 1);
  avgDailyFreeSec = Math.min(avgDailyFreeSec, 24 * 3600 - 1);

  const activeDaysCount = Math.max(1, numDays);
  const avgInboundPerDay = inDaysCount > 0 ? Math.round(totInbound / inDaysCount) : Math.round(totInbound / activeDaysCount);
  const avgOutboundPerDay = outDaysCount > 0 ? Math.round(totOutbound / outDaysCount) : Math.round(totOutbound / activeDaysCount);
  const avgCallsPerAgent = activeAgentsNum > 0 ? Math.round(totCalls / activeDaysCount / activeAgentsNum) : 0;

  const inboundAnsRate = totInbound > 0 ? ((totInboundAns / totInbound) * 100).toFixed(1) : "0.0";
  const outboundAnsRate = totOutbound > 0 ? ((totOutboundAns / totOutbound) * 100).toFixed(1) : "0.0";
  const availableShiftSec = Math.max(1, avgDailyLoginSec - avgDailyBreakSec);
  const onCallShiftSec = Math.max(0, availableShiftSec - avgDailyFreeSec);
  const occupancyPct = avgDailyLoginSec > 0 ? ((onCallShiftSec / availableShiftSec) * 100).toFixed(1) : "0.0";
  const acwSec = Math.max(0, avgHandlingSec - avgTalkSec);
  const acwFormatted =
    acwSec >= 60 ? `${Math.floor(acwSec / 60)}m ${(acwSec % 60).toString().padStart(2, "0")}s` : `${acwSec}s`;

  const activeIdRatios = !hasHiddenAgents
    ? { outRatio: 1, inRatio: 1, outAnsRatio: 1, inAnsRatio: 1 }
    : {
        outRatio: rawCallTotals.totOutbound > 0 ? totOutbound / rawCallTotals.totOutbound : 0,
        inRatio: rawCallTotals.totInbound > 0 ? totInbound / rawCallTotals.totInbound : 0,
        outAnsRatio: rawCallTotals.totOutboundAns > 0 ? totOutboundAns / rawCallTotals.totOutboundAns : 0,
        inAnsRatio: rawCallTotals.totInboundAns > 0 ? totInboundAns / rawCallTotals.totInboundAns : 0,
      };

  return {
    isSingleDay,
    totCalls,
    totInbound,
    totInboundAns,
    totOutbound,
    totOutboundAns,
    totAns,
    totAbandoned,
    abandonedRate,
    totHandlingSec,
    totTalkSec,
    totHandlingFormatted: formatDurationHoursMins(totHandlingSec),
    avgHandlingFormatted: formatDurationMinSec(avgHandlingSec),
    totTalkFormatted: formatDurationHoursMins(totTalkSec),
    avgTalkFormatted: formatDurationMinSec(avgTalkSec),
    avgAnsRate,
    activeAgentsNum,
    activeAgentsStr: String(activeAgentsNum),
    avgDailyLoginFormatted: formatDurationHoursMins(avgDailyLoginSec),
    avgDailyBreakFormatted: formatDurationHoursMins(avgDailyBreakSec),
    avgDailyWrapupFormatted: `${avgDailyWrapupSec}s`,
    avgDailyFreeFormatted: formatDurationHoursMins(avgDailyFreeSec),
    avgInboundPerDay,
    avgOutboundPerDay,
    avgCallsPerAgent,
    inboundAnsRate,
    outboundAnsRate,
    occupancyPct,
    acwFormatted,
    daysCount: activeDaysCount,
    inDaysCount,
    outDaysCount,
    activeIdRatios,
  };
}
