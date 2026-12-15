import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { runCZentrixExtraction } from "@/lib/czentrixExtractor";

const execFileAsync = promisify(execFile);
const CORRELATED_DATA_FILE = path.join(process.cwd(), "public", "data", "crm_czentrix_correlated.json");
const CORRELATED_TMP_FILE = "/tmp/crm_czentrix_correlated.json";
const DAILY_CACHE_FILE = path.join(process.cwd(), "public", "data", "crm_czentrix_daily_cache.json");
const DAILY_CACHE_TMP_FILE = "/tmp/crm_czentrix_daily_cache.json";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXCLUDED_AGENT_IDS = new Set(["460759"]);

function readCorrelatedSnapshot(): any | null {
  for (const file of [CORRELATED_TMP_FILE, CORRELATED_DATA_FILE]) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, "utf-8"));
      }
    } catch {}
  }
  return null;
}

function readDailyCache(): { sync_time?: string; days?: Record<string, any> } | null {
  for (const file of [DAILY_CACHE_TMP_FILE, DAILY_CACHE_FILE]) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, "utf-8"));
      }
    } catch {}
  }
  return null;
}

function buildAgentAnalyticsFromCache(
  cache: { sync_time?: string; days?: Record<string, any> },
  fromDate?: string | null,
  toDate?: string | null
) {
  const allDays = Object.keys(cache.days || {}).sort();
  const from = fromDate && DATE_RE.test(fromDate) ? fromDate : allDays[0] || "";
  const to = toDate && DATE_RE.test(toDate) ? toDate : allDays[allDays.length - 1] || "";

  const selectedDays = allDays.filter((d) => (!from || d >= from) && (!to || d <= to));
  const calls: any[] = [];
  const dayIdSummary: Record<string, any> = {};
  const dayIdCounts: Record<string, number> = {};

  for (const d of selectedDays) {
    const entry = cache.days?.[d];
    if (!entry) continue;
    for (const c of entry.calls || []) {
      const aid = String(c.agent_id || "");
      if (EXCLUDED_AGENT_IDS.has(aid)) continue;
      calls.push(c);
      const k = `${d}|${aid}`;
      dayIdCounts[k] = (dayIdCounts[k] || 0) + 1;
    }
    for (const [aid, row] of Object.entries(entry.id_summary || {})) {
      if (EXCLUDED_AGENT_IDS.has(aid)) continue;
      dayIdSummary[`${d}|${aid}`] = row;
    }
  }

  const agMap: Record<string, any> = {};
  for (const c of calls) {
    const agName = String(c.agent_name || "").trim();
    if (!agName) continue;
    const cDate = c.date || String(c.date_time || "").slice(0, 10);
    const aid = String(c.agent_id || "");
    if (!agMap[agName]) {
      agMap[agName] = {
        agent_name: agName,
        czentrix_ids: new Set<string>(),
        dates: new Set<string>(),
        total_calls: 0,
        connected_calls: 0,
        outbound_dialed: 0,
        outbound_connected: 0,
        inbound_recv: 0,
        inbound_answered: 0,
        missing_forms: 0,
        total_talk_sec: 0,
        total_handling_sec: 0,
        total_wrap_sec: 0,
        day_id_shares: {} as Record<string, number>,
      };
    }
    const st = agMap[agName];
    if (aid) st.czentrix_ids.add(aid);
    if (cDate) st.dates.add(cDate);
    st.total_calls += 1;
    const dk = `${cDate}|${aid}`;
    st.day_id_shares[dk] = (st.day_id_shares[dk] || 0) + 1;
    const isConn = String(c.status || "").toLowerCase() === "answered";
    if (isConn) {
      st.connected_calls += 1;
      if (!c.crm_form_filled) st.missing_forms += 1;
    }
    if (c.orientation === "INBOUND") {
      st.inbound_recv += 1;
      if (isConn) st.inbound_answered += 1;
    } else {
      st.outbound_dialed += 1;
      if (isConn) st.outbound_connected += 1;
    }
    if (isConn) {
      st.total_talk_sec += Number(c.duration_sec || 0);
      st.total_handling_sec += Number(c.handling_sec ?? c.duration_sec ?? 0);
    }
    st.total_wrap_sec += Number(c.wrap_sec || 0);
  }

  const rows = Object.values(agMap).map((st: any) => {
    const tot = st.total_calls;
    const conn = st.connected_calls;
    const daysCnt = Math.max(1, st.dates.size);
    let freeSec = 0;
    let breakSec = 0;
    let wrapFromSummary = 0;
    for (const [dk, agCnt] of Object.entries(st.day_id_shares) as [string, number][]) {
      const totForDayId = Math.max(1, dayIdCounts[dk] || 1);
      const ratio = agCnt / totForDayId;
      const rowSum = dayIdSummary[dk];
      if (rowSum) {
        freeSec += Math.round((rowSum.idle_sec || 0) * ratio);
        breakSec += Math.round((rowSum.aux_sec || 0) * ratio);
        wrapFromSummary += Math.round((rowSum.wrap_sec || 0) * ratio);
      }
    }
    const totWrap = st.total_wrap_sec > 0 ? st.total_wrap_sec : wrapFromSummary;
    return {
      agent_name: st.agent_name,
      czentrix_ids: Array.from(st.czentrix_ids).sort(),
      active_days: daysCnt,
      total_calls: tot,
      connected_calls: conn,
      connect_rate: tot > 0 ? Number(((conn / tot) * 100).toFixed(1)) : 0,
      outbound_dialed: st.outbound_dialed,
      outbound_connected: st.outbound_connected,
      inbound_recv: st.inbound_recv,
      inbound_answered: st.inbound_answered,
      missing_forms: st.missing_forms,
      total_handling_sec: st.total_handling_sec,
      total_talk_sec: st.total_talk_sec,
      avg_talk_sec: conn > 0 ? Math.round(st.total_talk_sec / conn) : 0,
      avg_handling_sec: conn > 0 ? Math.round(st.total_handling_sec / conn) : 0,
      avg_daily_talk_sec: Math.round(st.total_talk_sec / daysCnt),
      avg_daily_free_sec: Math.round(freeSec / daysCnt),
      avg_daily_break_sec: Math.round(breakSec / daysCnt),
      avg_daily_wrap_sec: Math.round(totWrap / daysCnt),
    };
  }).sort((a, b) => {
    const aUn = a.agent_name.startsWith("Unassigned") ? 1 : 0;
    const bUn = b.agent_name.startsWith("Unassigned") ? 1 : 0;
    if (aUn !== bUn) return aUn - bUn;
    return b.total_calls - a.total_calls;
  });

  const crmByAgent: Record<string, { totalCalls: number; inboundRecv: number; outboundDialed: number }> = {};
  const crmTotals = { totalCalls: 0, inboundRecv: 0, outboundDialed: 0 };
  for (const d of selectedDays) {
    const entry = cache.days?.[d];
    if (!entry?.crm_by_agent) continue;
    for (const [agKey, st] of Object.entries(entry.crm_by_agent) as [string, any][]) {
      if (!crmByAgent[agKey]) {
        crmByAgent[agKey] = { totalCalls: 0, inboundRecv: 0, outboundDialed: 0 };
      }
      const tot = Number(st?.total_calls || 0);
      const inb = Number(st?.inbound || 0);
      const out = Number(st?.outbound || 0);
      crmByAgent[agKey].totalCalls += tot;
      crmByAgent[agKey].inboundRecv += inb;
      crmByAgent[agKey].outboundDialed += out;
      crmTotals.totalCalls += tot;
      crmTotals.inboundRecv += inb;
      crmTotals.outboundDialed += out;
    }
  }

  return {
    sync_time: cache.sync_time,
    date_range: { start_date: from, end_date: to },
    cached_dates: allDays,
    agent_czentrix_analytics: rows,
    crm_agent_analytics: crmTotals.totalCalls > 0 ? { by_agent: crmByAgent, totals: crmTotals } : null,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");
    const view = searchParams.get("view");

    if (view === "agent_analytics") {
      const cache = readDailyCache();
      if (cache?.days) {
        return NextResponse.json({
          success: true,
          data: buildAgentAnalyticsFromCache(cache, fromDate, toDate),
        });
      }
      const data = readCorrelatedSnapshot();
      if (!data) {
        return NextResponse.json({
          success: false,
          message: "No correlation data found. Please trigger a sync.",
          data: null,
        }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        data: {
          sync_time: data.sync_time,
          date_range: data.date_range,
          cached_dates: [],
          agent_czentrix_analytics: Array.isArray(data.agent_czentrix_analytics)
            ? data.agent_czentrix_analytics.filter((r: any) => !String(r?.agent_name || "").includes("460759"))
            : [],
        },
      });
    }

    const data = readCorrelatedSnapshot();
    if (!data) {
      return NextResponse.json({
        success: false,
        message: "No correlation data found. Please trigger a sync.",
        data: null,
      }, { status: 404 });
    }

    // If all-time requested (from <= 2026-08-25) or no parameters, return complete snapshot
    const isAllTime = (fromDate && fromDate <= "2026-08-25") || (!fromDate && !toDate);
    if (isAllTime) {
      return NextResponse.json({
        success: true,
        data,
      });
    }

    // If specific date sub-range provided, filter calls in-memory
    if (fromDate || toDate) {
      const from = fromDate || "2000-01-01";
      const to = toDate || "2099-12-31";

      const filteredCalls = (data.calls || []).filter((c: any) => {
        const callDate = (c.date_time || "").slice(0, 10);
        return callDate >= from && callDate <= to;
      });

      // Recalculate agent breakdown and summary for the filtered subset
      const agentMap: Record<string, any> = {};
      for (const c of filteredCalls) {
        // If agent_name is blank or empty, group per C-Zentrix ID with blank agent_name
        const rawName = (c.agent_name || "").trim();
        const mapKey = rawName ? rawName : `_unassigned_${c.agent_id || "dialer"}`;
        if (!agentMap[mapKey]) {
          agentMap[mapKey] = {
            agent_name: rawName, // Blank if no CRM form
            czentrix_ids: new Set<string>(),
            total_calls: 0,
            inbound_calls: 0,
            outbound_calls: 0,
            forms_filled: 0,
            missed_forms: 0,
            total_duration_sec: 0,
            last_call_time: "",
          };
        }
        const st = agentMap[mapKey];
        if (c.agent_id && c.agent_id !== "0") {
          st.czentrix_ids.add(c.agent_id);
        }
        st.total_calls++;
        if (c.orientation === "INBOUND") st.inbound_calls++;
        else st.outbound_calls++;

        if (c.crm_form_filled) st.forms_filled++;
        else st.missed_forms++;

        st.total_duration_sec += c.duration_sec || 0;
        if (c.date_time > st.last_call_time) st.last_call_time = c.date_time;
      }

      // Sort named agents by total calls descending, followed by unassigned ID rows
      const filteredAgents = Object.values(agentMap).map((st: any) => {
        const compliance = st.total_calls > 0 ? Number(((st.forms_filled / st.total_calls) * 100).toFixed(1)) : 0;
        const avgSec = st.total_calls > 0 ? Math.round(st.total_duration_sec / st.total_calls) : 0;
        return {
          ...st,
          czentrix_ids: Array.from(st.czentrix_ids),
          form_compliance_pct: compliance,
          avg_duration_sec: avgSec,
          total_duration_formatted: formatSeconds(st.total_duration_sec),
          avg_duration_formatted: formatSeconds(avgSec),
        };
      }).sort((a, b) => {
        const aBlank = !a.agent_name;
        const bBlank = !b.agent_name;
        if (aBlank && !bBlank) return 1;
        if (!aBlank && bBlank) return -1;
        return b.total_calls - a.total_calls;
      });

      const totCalls = filteredCalls.length;
      const totFilled = filteredCalls.filter((c: any) => c.crm_form_filled).length;
      const totSec = filteredCalls.reduce((acc: number, c: any) => acc + (c.duration_sec || 0), 0);
      const avgSec = totCalls > 0 ? Math.round(totSec / totCalls) : 0;
      const activeNamedAgents = filteredAgents.filter((a: any) => Boolean(a.agent_name)).length;

      return NextResponse.json({
        success: true,
        data: {
          ...data,
          summary: {
            total_calls: totCalls,
            inbound_calls: filteredCalls.filter((c: any) => c.orientation === "INBOUND").length,
            outbound_calls: filteredCalls.filter((c: any) => c.orientation === "OUTBOUND").length,
            forms_filled: totFilled,
            missed_forms: totCalls - totFilled,
            form_compliance_pct: totCalls > 0 ? Number(((totFilled / totCalls) * 100).toFixed(1)) : 0,
            active_agents: activeNamedAgents,
            total_duration_sec: totSec,
            total_duration_formatted: formatSeconds(totSec),
            avg_duration_sec: avgSec,
            avg_duration_formatted: formatSeconds(avgSec),
          },
          agents: filteredAgents,
          calls: filteredCalls,
          date_range: { start_date: from, end_date: to },
        },
      });
    }

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      message: err.message || "Failed to load correlation data",
    }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { from_date, to_date } = body;

    const todayStr = new Date().toISOString().slice(0, 10);
    const startDate = typeof from_date === "string" && DATE_RE.test(from_date) ? from_date : todayStr;
    const endDate = typeof to_date === "string" && DATE_RE.test(to_date) ? to_date : startDate;

    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const scriptPath = path.join(process.cwd(), "scripts", "crm_czentrix_correlator.py");

    if (!isServerless && fs.existsSync(scriptPath)) {
      try {
        console.log(`[API CRM x C-Zentrix] Executing correlator (${startDate} -> ${endDate})`);
        const args = [scriptPath, "--start", startDate, "--end", endDate];
        if (body?.force) args.push("--force");
        await Promise.all([
          execFileAsync("python", args, {
            timeout: 120000,
            env: { ...process.env },
          }),
          runCZentrixExtraction().catch((e) => {
            console.warn("[API CRM x C-Zentrix] C-Zentrix global snapshot sync notice:", e?.message);
          }),
        ]);
      } catch (pyErr: any) {
        console.warn("[API CRM x C-Zentrix] Python correlator unavailable or failed:", pyErr?.message);
        const existingData = readCorrelatedSnapshot();
        if (existingData) {
          return NextResponse.json({
            success: true,
            message: "Loaded latest precomputed CRM x C-Zentrix correlation snapshot.",
            data: existingData,
          });
        }
        return NextResponse.json({
          success: false,
          message: pyErr?.message || "Failed to run correlation script",
        }, { status: 500 });
      }
    }

    const data = readCorrelatedSnapshot();
    if (data) {
      return NextResponse.json({
        success: true,
        message: isServerless
          ? "Loaded latest CRM x C-Zentrix correlation snapshot (serverless mode)."
          : "Successfully synchronized and correlated CRM with C-Zentrix!",
        data,
      });
    }

    return NextResponse.json({
      success: false,
      message: "Sync completed but correlation snapshot was not found.",
    }, { status: 500 });
  } catch (err: any) {
    console.error("[API CRM x C-Zentrix] Error during sync:", err);
    return NextResponse.json({
      success: false,
      message: err.message || "Failed to run correlation script",
    }, { status: 500 });
  }
}

function formatSeconds(seconds: number): string {
  if (seconds <= 0) return "0s";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
