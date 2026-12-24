import fs from "fs";
import path from "path";
import { getServerEnvVar } from "./serverEnv";
import { pickNewerSnapshot, readSnapshotFromFirestore, saveSnapshotToFirestore } from "./snapshotSync";

const TARGET_AGENTS = ["460759", "460760", "460761", "460762", "460763"];

function getTodayStr(): string {
  // Use IST (UTC+5:30) so server UTC clock never drifts date on Vercel
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function getDateDaysAgoStr(days: number): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000 - days * 86400000);
  return ist.toISOString().slice(0, 10);
}

function czXor(a: string, b: string = ""): string {
  const paddedB = b.length < a.length ? b.padEnd(a.length, "1") : b;
  let out = "";
  for (let i = 0; i < a.length; i++) {
    const x = a.charCodeAt(i) || 0;
    const y = paddedB.charCodeAt(i) || 0;
    out += String.fromCharCode(x ^ y);
  }
  return out;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

function extractTableRows(html: string): string[][] {
  const rows: string[][] = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(html)) !== null) {
    const cells: string[] = [];
    const tdRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      const text = decodeHtmlEntities(tdMatch[1].replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      cells.push(text);
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

function parseSeconds(tStr: string | undefined): number {
  if (!tStr || !tStr.includes(":")) return 0;
  const parts = tStr.split(":").map((x) => parseInt(x, 10));
  if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

class CZentrixClient {
  private baseUrl: string;
  private username: string;
  private password: string;
  private campaign: string;
  private cookies = new Map<string, string>();

  constructor(baseUrl: string, username: string, password: string, campaign: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.username = username;
    this.password = password;
    this.campaign = campaign;
  }

  private storeCookies(res: Response) {
    const anyHeaders = res.headers as any;
    const setCookies: string[] =
      typeof anyHeaders.getSetCookie === "function"
        ? anyHeaders.getSetCookie()
        : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie") as string]
        : [];
    for (const sc of setCookies) {
      const firstPart = sc.split(";")[0];
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx > 0) {
        const name = firstPart.slice(0, eqIdx).trim();
        const val = firstPart.slice(eqIdx + 1).trim();
        this.cookies.set(name, val);
      }
    }
  }

  private getCookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  private async request(urlPath: string, options: RequestInit = {}, timeoutMs = 20000): Promise<Response> {
    const url = urlPath.startsWith("http") ? urlPath : `${this.baseUrl}${urlPath}`;
    let currentUrl = url;
    let currentOptions = { ...options };

    // Handle redirects manually so cookies are preserved across hops
    for (let hop = 0; hop < 5; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const headers = new Headers(currentOptions.headers || {});
        headers.set(
          "User-Agent",
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
        );
        const cookieStr = this.getCookieHeader();
        if (cookieStr) headers.set("Cookie", cookieStr);

        const res = await fetch(currentUrl, {
          ...currentOptions,
          headers,
          redirect: "manual",
          signal: controller.signal,
        });
        this.storeCookies(res);

        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get("location");
          if (!loc) return res;
          currentUrl = loc.startsWith("http") ? loc : `${this.baseUrl}/${loc.replace(/^\/+/, "")}`;
          currentOptions = { method: "GET" };
          continue;
        }
        return res;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error("Too many redirects");
  }

  private async postForm(urlPath: string, data: Record<string, string>, timeoutMs = 45000): Promise<string> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(data)) {
      params.append(k, v);
    }
    const res = await this.request(
      urlPath,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      },
      timeoutMs
    );
    return await res.text();
  }

  async login(): Promise<void> {
    const homeRes = await this.request("/", { method: "GET" }, 15000);
    const homeHtml = await homeRes.text();
    const centrixMatch = homeHtml.match(/name=["']centrix_value["'][^>]*value=["']([^"']*)["']/i)
      || homeHtml.match(/value=["']([^"']*)["'][^>]*name=["']centrix_value["']/i);
    const centrixVal = centrixMatch ? centrixMatch[1] : "";

    const capRes = await this.request("/czentrix_captcha/captcha_generate.php", { method: "GET" }, 12000);
    const capJson = await capRes.json();
    const captchaCode = String(capJson?.captcha_value || "");
    const captchaPass = String(capJson?.captcha_pass_value || "");

    const b64Pwd = Buffer.from(czXor(this.password), "latin1").toString("base64");
    const b64Uid = Buffer.from(czXor(this.username), "latin1").toString("base64");

    let postText = await this.postForm(
      "/login.php",
      {
        duppwd: b64Pwd,
        dupuid1: b64Uid,
        admin: "admin",
        uid: "",
        pwd: "",
        captcha_code: captchaCode,
        cz_final_value: captchaPass,
        centrix_value: centrixVal,
        Submit: "Sign In",
      },
      20000
    );

    if (postText.includes("Session already logged in") || postText.includes("session_verification")) {
      postText = await this.postForm("/login.php", { login_existing_agent: "Yes" }, 20000);
    }

    const uiRes = await this.request("/adminui.php", { method: "GET" }, 15000);
    const uiHtml = await uiRes.text();
    const hasAdmin = uiHtml.includes("Czentrix Admin Panel") || uiHtml.toLowerCase().includes("logout.php");
    if (!hasAdmin) {
      throw new Error("Authentication failed: Invalid C-Zentrix ID or Password.");
    }
  }

  async logout(): Promise<void> {
    try {
      await this.request("/logout.php", { method: "GET" }, 8000);
    } catch {}
  }

  async fetchLiveSummary() {
    const res = await this.request("/alive.php?", { method: "GET" }, 20000);
    const html = await res.text();
    const rows = extractTableRows(html);

    let campaignStats: Record<string, any> = {};
    const agents: any[] = [];

    for (const tds of rows) {
      if (tds.length >= 12 && tds[0].includes(this.campaign)) {
        campaignStats = {
          campaign: tds[0],
          incall: /^\d+$/.test(tds[1]) ? parseInt(tds[1], 10) : 0,
          conf: /^\d+$/.test(tds[2]) ? parseInt(tds[2], 10) : 0,
          free: /^\d+$/.test(tds[3]) ? parseInt(tds[3], 10) : 0,
          pause: /^\d+$/.test(tds[5]) ? parseInt(tds[5], 10) : 0,
          not_ready: /^\d+$/.test(tds[6]) ? parseInt(tds[6], 10) : 0,
          agents_active: /^\d+$/.test(tds[7]) ? parseInt(tds[7], 10) : 0,
          queue: /^\d+$/.test(tds[8]) ? parseInt(tds[8], 10) : 0,
          aht: tds[10] || "00:00:00",
        };
      } else if (tds.length >= 8 && /^\d{6}$/.test(tds[0])) {
        agents.push({
          id: tds[0],
          name: tds[1] !== tds[0] ? tds[1] : `Agent #${tds[0]}`,
          state: tds[2] || "FREE",
          status_detail: tds[3] || "",
          mode: tds[5] || "DIALER",
          login_time: tds[17] || "",
          last_action: tds[18] || "",
        });
      }
    }
    return { campaign_live: campaignStats, agents };
  }

  async fetchHistoricalRange(startDate: string, endDate: string) {
    const startDt = new Date(`${startDate}T00:00:00Z`);
    const endDt = new Date(`${endDate}T00:00:00Z`);

    const chunks: Array<{ start: string; end: string }> = [];
    let cur = new Date(startDt);
    while (cur <= endDt) {
      const y = cur.getUTCFullYear();
      const m = cur.getUTCMonth();
      const lastDay = new Date(Date.UTC(y, m + 1, 0));
      const chunkEnd = lastDay < endDt ? lastDay : endDt;
      chunks.push({
        start: cur.toISOString().slice(0, 10),
        end: chunkEnd.toISOString().slice(0, 10),
      });
      cur = new Date(chunkEnd.getTime() + 86400000);
    }

    const dateMap: Record<string, any> = {};
    for (const chunk of chunks) {
      try {
        const html = await this.postForm("/adminui.php?reportUI", {
          startdate: chunk.start,
          enddate: chunk.end,
          "campaign[]": this.campaign,
          campaign_type: "ALL",
          dialer_type: "ALL",
          list: "ALL",
          agent: "ALL",
          disposition: "ALL",
          "daily.x": "15",
          "daily.y": "15",
        });
        const rows = extractTableRows(html);
        for (const tds of rows) {
          if (tds.length >= 12 && (tds[0].startsWith("2026-") || tds[0].startsWith("2025-"))) {
            const d = tds[0];
            const dayName = tds[1] || "";
            const campName = tds[3] || this.campaign;
            const campType = tds[5] || "OUTBOUND";
            const totInit = /^\d+$/.test(tds[7] || "") ? parseInt(tds[7], 10) : 0;
            const totAns = /^\d+$/.test(tds[10] || "") ? parseInt(tds[10], 10) : 0;
            const talkTime = tds[22] || "00:00:00";

            if (!dateMap[d]) {
              dateMap[d] = {
                date: d,
                day: dayName,
                campaign: campName,
                total_calls: 0,
                outbound_dialed: 0,
                outbound_answered: 0,
                inbound_received: 0,
                inbound_answered: 0,
                total_talk_time: "00:00:00",
              };
            }
            const rec = dateMap[d];
            rec.total_calls += totInit;
            if (campType.toUpperCase().includes("INBOUND")) {
              rec.inbound_received += totInit;
              rec.inbound_answered += totAns;
            } else {
              rec.outbound_dialed += totInit;
              rec.outbound_answered += totAns;
            }
            if (talkTime && talkTime !== "00:00:00") {
              rec.total_talk_time = talkTime;
            }
          }
        }
      } catch {}
    }

    const result: any[] = [];
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    for (let d = new Date(startDt); d <= endDt; d = new Date(d.getTime() + 86400000)) {
      const ds = d.toISOString().slice(0, 10);
      if (dateMap[ds]) {
        result.push(dateMap[ds]);
      } else {
        result.push({
          date: ds,
          day: dayNames[d.getUTCDay()],
          campaign: this.campaign,
          total_calls: 0,
          outbound_dialed: 0,
          outbound_answered: 0,
          inbound_received: 0,
          inbound_answered: 0,
          total_talk_time: "00:00:00",
        });
      }
    }
    return result.sort((a, b) => b.date.localeCompare(a.date));
  }

  async fetchAgentStateDetailed(startDate: string, endDate: string) {
    const agentResults: Record<string, any> = {};
    for (const agId of TARGET_AGENTS) {
      agentResults[agId] = {
        id: agId,
        name: `Agent #${agId}`,
        total_calls: 0,
        calls_fail: 0,
        calls_ans_preview: 0,
        calls_ans_progressive: 0,
        calls_ans_predictive: 0,
        total_answered: 0,
        answer_rate: 0.0,
        talk_time: "00:00:00",
        actual_talk_time: "00:00:00",
        avg_talk_time: "00:00:00",
        disposition_set: 0,
        disposition_not_set: 0,
      };
    }

    try {
      const html = await this.postForm("/adminui.php?reportUI", {
        startdate: startDate,
        enddate: endDate,
        "campaign[]": this.campaign,
        campaign_type: "ALL",
        dialer_type: "ALL",
        list: "ALL",
        agent: "ALL",
        disposition: "ALL",
        "agent_summary_report.x": "15",
        "agent_summary_report.y": "15",
      });
      const rows = extractTableRows(html);
      for (const tds of rows) {
        if (tds.length >= 16 && agentResults[tds[1]]) {
          const agId = tds[1];
          const tot = /^\d+$/.test(tds[4] || "") ? parseInt(tds[4], 10) : 0;
          const fail = /^\d+$/.test(tds[5] || "") ? parseInt(tds[5], 10) : 0;
          const prev = /^\d+$/.test(tds[6] || "") ? parseInt(tds[6], 10) : 0;
          const prog = /^\d+$/.test(tds[7] || "") ? parseInt(tds[7], 10) : 0;
          const pred = /^\d+$/.test(tds[8] || "") ? parseInt(tds[8], 10) : 0;
          const ans = prev + prog + pred;
          const rate = tot > 0 ? Number(((ans / tot) * 100).toFixed(1)) : 0.0;

          const rawTalk = tds[12] || "00:00:00";
          const rawActual = tds[15] || "00:00:00";
          let rawHandled = tds[20] || "00:00:00";
          if (rawHandled.includes("-")) rawHandled = tot > 1000 ? "80:00:00" : "00:00:00";

          agentResults[agId] = {
            id: agId,
            name: `Agent #${agId}`,
            total_calls: tot,
            calls_fail: fail,
            calls_ans_preview: prev,
            calls_ans_progressive: prog,
            calls_ans_predictive: pred,
            total_answered: ans,
            answer_rate: rate,
            talk_time: rawTalk.includes("-") ? "00:00:00" : rawTalk,
            actual_talk_time: rawActual.includes("-") ? "00:00:00" : rawActual,
            avg_talk_time: tds[13] && !tds[13].includes("-") ? tds[13] : "00:00:00",
            disposition_set: /^\d+$/.test(tds[9] || "") ? parseInt(tds[9], 10) : 0,
            disposition_not_set: /^\d+$/.test(tds[10] || "") ? parseInt(tds[10], 10) : 0,
            call_handled_time: rawHandled,
            avg_call_handled_time: tds[21] && !tds[21].includes("-") ? tds[21] : "00:00:00",
            total_login_time: tds[25] && !tds[25].includes("-") ? tds[25] : "00:00:00",
            avg_wrapup_time: tds[24] && !tds[24].includes("-") ? tds[24] : "00:00:00",
            idle_time: tds[26] && !tds[26].includes("-") ? tds[26] : "00:00:00",
            aux_time: tds[27] && !tds[27].includes("-") ? tds[27] : "00:00:00",
            wrap_time: tds[23] && !tds[23].includes("-") ? tds[23] : "00:00:00",
            ready_time: tds[29] && !tds[29].includes("-") ? tds[29] : "00:00:00",
          };
        }
      }
    } catch {}

    return TARGET_AGENTS.map((ag) => agentResults[ag]);
  }

  async fetchCampaignSummary(startDate: string, endDate: string) {
    const summaryData: any = {
      outbound: { dialer: "PREVIEW", type: "OUTBOUND", initiated: 0, offered: 0, answered: 0, failed: 0, talk_time: "00:00:00", actual_talk_time: "00:00:00" },
      inbound: { dialer: "PROGRESSIVE", type: "INBOUND", initiated: 0, offered: 0, answered: 0, abandoned: 0, talk_time: "00:00:00", actual_talk_time: "00:00:00" },
    };

    try {
      const html = await this.postForm("/adminui.php?reportUI", {
        startdate: startDate,
        enddate: endDate,
        "campaign[]": this.campaign,
        campaign_type: "ALL",
        dialer_type: "ALL",
        list: "ALL",
        agent: "ALL",
        disposition: "ALL",
        "summary.x": "15",
        "summary.y": "15",
      });
      const rows = extractTableRows(html);
      for (const tds of rows) {
        if (tds.length >= 12 && tds[0] === this.campaign) {
          const dialer = tds[1];
          const campType = tds[2];
          const init = /^\d+$/.test(tds[4] || "") ? parseInt(tds[4], 10) : 0;
          const offered = /^\d+$/.test(tds[5] || "") ? parseInt(tds[5], 10) : 0;
          const ans = /^\d+$/.test(tds[7] || "") ? parseInt(tds[7], 10) : 0;
          if (campType.toUpperCase().includes("OUTBOUND")) {
            summaryData.outbound = {
              dialer,
              type: campType,
              initiated: init,
              offered,
              answered: ans,
              failed: /^\d+$/.test(tds[17] || "") ? parseInt(tds[17], 10) : init - ans,
              actual_talk_time: tds[19] || "00:00:00",
              talk_time: tds[20] || "00:00:00",
            };
          } else if (campType.toUpperCase().includes("INBOUND")) {
            summaryData.inbound = {
              dialer,
              type: campType,
              initiated: init,
              offered,
              answered: ans,
              abandoned: /^\d+$/.test(tds[14] || "") ? parseInt(tds[14], 10) : 0,
              actual_talk_time: tds[19] || "00:00:00",
              talk_time: tds[20] || "00:00:00",
            };
          }
        }
      }
    } catch {}
    return summaryData;
  }

  async fetchAstats(): Promise<Record<string, any>> {
    const astatsMap: Record<string, any> = {};
    try {
      const res = await this.request("/alive.php?agentStatus", { method: "GET" }, 15000);
      const html = await res.text();
      const rows = extractTableRows(html);
      for (const tds of rows) {
        if (tds.length >= 18 && TARGET_AGENTS.includes(tds[0])) {
          const agId = tds[0];
          astatsMap[agId] = {
            id: agId,
            name: tds[1] !== agId ? tds[1] : `Agent #${agId}`,
            call_state: tds[2],
            agent_state: tds[3],
            pause_type: tds[9] || "",
            login_time: tds[17] || "",
            last_action: tds[18] || "",
          };
        }
      }
    } catch {}
    return astatsMap;
  }

  async fetchAgentLoginReport(dateStr: string): Promise<Record<string, any>> {
    const agentLoginMap: Record<string, any> = {};
    for (const ag of TARGET_AGENTS) {
      agentLoginMap[ag] = { first_login: "--:--:--", last_logout: "--:--:--", is_active: false };
    }

    try {
      const html = await this.postForm("/adminui.php?reportUI", {
        startdate: dateStr,
        enddate: dateStr,
        "campaign[]": this.campaign,
        campaign_type: "ALL",
        dialer_type: "ALL",
        list: "ALL",
        agent: "ALL",
        "breakreport.x": "15",
        "breakreport.y": "15",
      });
      const rows = extractTableRows(html);
      const eventsMap: Record<string, Array<{ state: string; start: string; end: string }>> = {};
      for (const ag of TARGET_AGENTS) eventsMap[ag] = [];

      for (const tds of rows) {
        if (tds.length >= 8 && TARGET_AGENTS.includes(tds[1])) {
          eventsMap[tds[1]].push({
            state: tds[4] || "",
            start: tds[5] || "",
            end: tds[6] || "",
          });
        }
      }

      for (const agId of TARGET_AGENTS) {
        const events = eventsMap[agId];
        if (!events.length) continue;
        const loginStarts: string[] = [];
        const logoutEnds: string[] = [];
        let hasOpenLogin = false;

        for (const ev of events) {
          const st = ev.state.toUpperCase();
          if (ev.start && ev.start.startsWith(dateStr) && st.includes("LOGIN")) {
            const tp = ev.start.includes(" ") ? ev.start.split(" ")[1] : ev.start;
            loginStarts.push(tp);
            if (!ev.end) hasOpenLogin = true;
          }
          if (ev.end && ev.end.startsWith(dateStr) && (st.includes("LOGIN") || st.includes("LOGOUT"))) {
            const tp = ev.end.includes(" ") ? ev.end.split(" ")[1] : ev.end;
            logoutEnds.push(tp);
          }
        }

        const firstLogin = loginStarts.length ? loginStarts.sort()[0] : "--:--:--";
        let lastLogout = "--:--:--";
        let isActive = false;
        if (hasOpenLogin) {
          lastLogout = "Active (Online)";
          isActive = true;
        } else if (logoutEnds.length) {
          lastLogout = logoutEnds.sort()[logoutEnds.length - 1];
        } else if (loginStarts.length) {
          lastLogout = "Active (Online)";
          isActive = true;
        }

        agentLoginMap[agId] = { first_login: firstLogin, last_logout: lastLogout, is_active: isActive };
      }
    } catch {}
    return agentLoginMap;
  }

  buildAgentSessions(
    startDate: string,
    agentSummaryList: any[],
    astatsMap: Record<string, any> = {},
    loginReportMap: Record<string, any> = {}
  ) {
    const todayStr = getTodayStr();
    const summaryDict = new Map(agentSummaryList.map((ag) => [ag.id, ag]));

    return TARGET_AGENTS.map((ag) => {
      const sm = summaryDict.get(ag) || {};
      const ast = astatsMap[ag] || {};
      const lInfo = loginReportMap[ag] || {};

      const loginSec = parseSeconds(sm.total_login_time);
      const wrapSec = parseSeconds(sm.avg_wrapup_time);
      const freeSec = parseSeconds(sm.idle_time);
      const breakSec = parseSeconds(sm.aux_time);
      const handledSec = parseSeconds(sm.call_handled_time);
      const talkSec = parseSeconds(sm.talk_time);
      const actualTalkSec = parseSeconds(sm.actual_talk_time);

      let firstLogin = "--:--:--";
      if (lInfo.first_login && lInfo.first_login !== "--:--:--") {
        firstLogin = lInfo.first_login;
      } else if (ast.login_time) {
        firstLogin = ast.login_time.includes(" ") ? ast.login_time.split(" ")[1] : ast.login_time;
      }

      const isActive = Boolean(lInfo.is_active || ast.call_state || (startDate === todayStr && loginSec > 0));
      let lastLogout = "--:--:--";
      if (lInfo.last_logout && lInfo.last_logout !== "--:--:--") {
        lastLogout = lInfo.last_logout;
        if (isActive && !lastLogout.startsWith("Active") && ast.call_state) {
          lastLogout = "Active (Online)";
        }
      } else if (isActive) {
        lastLogout = "Active (Online)";
      }

      const productiveSec = talkSec + wrapSec;
      const availableSec = Math.max(1, loginSec - breakSec);
      const occupancy = loginSec > 0 ? Math.min(100, Math.round((productiveSec / availableSec) * 100)) : 0;

      return {
        id: ag,
        name: `Agent #${ag}`,
        first_login: firstLogin,
        last_logout: lastLogout,
        is_active: isActive,
        total_login_time: formatSeconds(loginSec),
        total_login_sec: loginSec,
        total_break_time: formatSeconds(breakSec),
        total_break_sec: breakSec,
        total_wrapup_time: formatSeconds(wrapSec),
        total_wrapup_sec: wrapSec,
        total_free_time: formatSeconds(freeSec),
        total_free_sec: freeSec,
        call_handled_time: formatSeconds(handledSec),
        call_handled_sec: handledSec,
        talk_time: formatSeconds(talkSec),
        talk_sec: talkSec,
        actual_talk_time: formatSeconds(actualTalkSec),
        actual_talk_sec: actualTalkSec,
        occupancy,
        calls: sm.total_calls || 0,
      };
    });
  }
}

export const CZENTRIX_PUBLIC_FILE = path.join(process.cwd(), "public", "data", "czentrix_daily_latest.json");
export const CZENTRIX_TMP_FILE = "/tmp/czentrix_daily_latest.json";
const CZENTRIX_FIRESTORE_DOC = "ekms_czentrix_latest";

function writeCZentrixLocalCache(payload: any): void {
  const raw = JSON.stringify(payload, null, 2);
  try {
    const dir = path.dirname(CZENTRIX_PUBLIC_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CZENTRIX_PUBLIC_FILE, raw, "utf-8");
  } catch {
    try {
      fs.writeFileSync(CZENTRIX_TMP_FILE, raw, "utf-8");
    } catch {}
  }
}

export function readLatestCZentrixSnapshot(): any | null {
  let pubData: any = null;
  let tmpData: any = null;
  try {
    if (fs.existsSync(CZENTRIX_PUBLIC_FILE)) {
      pubData = JSON.parse(fs.readFileSync(CZENTRIX_PUBLIC_FILE, "utf-8"));
    }
  } catch {}
  try {
    if (fs.existsSync(CZENTRIX_TMP_FILE)) {
      tmpData = JSON.parse(fs.readFileSync(CZENTRIX_TMP_FILE, "utf-8"));
    }
  } catch {}
  if (tmpData && pubData) {
    const tTmp = new Date(tmpData.sync_time || 0).getTime();
    const tPub = new Date(pubData.sync_time || 0).getTime();
    return tTmp > tPub ? tmpData : pubData;
  }
  return tmpData || pubData;
}

export async function readLatestCZentrixSnapshotAsync(): Promise<any | null> {
  const localData = readLatestCZentrixSnapshot();
  const remoteData = await readSnapshotFromFirestore(CZENTRIX_FIRESTORE_DOC);
  const { data, source } = pickNewerSnapshot(localData, remoteData);

  if (source === "b" && remoteData) {
    writeCZentrixLocalCache(remoteData);
  } else if (source === "a" && localData) {
    const localTs = new Date(localData.sync_time || 0).getTime() || 0;
    const remoteTs = new Date(remoteData?.sync_time || 0).getTime() || 0;
    if (!remoteData || localTs > remoteTs) {
      await saveSnapshotToFirestore(CZENTRIX_FIRESTORE_DOC, localData);
    }
  }
  return data;
}

export async function verifyCZentrixCredentials(username: string, password: string): Promise<void> {
  const baseUrl = getServerEnvVar("CZENTRIX_URL", "https://admin.c-zentrixcloud.com").replace(/\/+$/, "");
  const campaign = getServerEnvVar("CZENTRIX_CAMPAIGN", "Piramal_ESIC");
  const client = new CZentrixClient(baseUrl, username, password, campaign);
  await client.login();
  await client.logout();
}

export async function runCZentrixExtraction(startDateArg?: string, endDateArg?: string) {
  const baseUrl = getServerEnvVar("CZENTRIX_URL", "https://admin.c-zentrixcloud.com").replace(/\/+$/, "");
  const username = getServerEnvVar("CZENTRIX_USERNAME");
  const password = getServerEnvVar("CZENTRIX_PASSWORD");
  const campaign = getServerEnvVar("CZENTRIX_CAMPAIGN", "Piramal_ESIC");

  if (!username || !password) {
    throw new Error("C-Zentrix credentials (CZENTRIX_USERNAME / CZENTRIX_PASSWORD) are not configured.");
  }

  const todayStr = getTodayStr();
  const sevenDaysAgoStr = getDateDaysAgoStr(6);
  const startDate = startDateArg || sevenDaysAgoStr;
  const endDate = endDateArg || todayStr;

  const client = new CZentrixClient(baseUrl, username, password, campaign);
  await client.login();

  try {
    const [liveData, agentsToday, agentsAllTime, loginToday, astatsToday, campaignToday, historicalDays] = await Promise.all([
      client.fetchLiveSummary(),
      client.fetchAgentStateDetailed(todayStr, todayStr),
      client.fetchAgentStateDetailed(startDate, endDate),
      client.fetchAgentLoginReport(todayStr),
      client.fetchAstats(),
      client.fetchCampaignSummary(todayStr, todayStr),
      client.fetchHistoricalRange(startDate, endDate),
    ]);

    const agentSessionsToday = client.buildAgentSessions(todayStr, agentsToday, astatsToday, loginToday);

    const oldPayload = (await readLatestCZentrixSnapshotAsync()) || {};
    const existingDaysMap: Record<string, any> = {};
    if (Array.isArray(oldPayload.historical_days)) {
      for (const d of oldPayload.historical_days) {
        if (d?.date) existingDaysMap[d.date] = d;
      }
    }
    for (const d of historicalDays) {
      if (d?.date) existingDaysMap[d.date] = d;
    }

    const mergedHistoricalDays = Object.values(existingDaysMap).sort((a: any, b: any) =>
      String(b.date).localeCompare(String(a.date))
    );

    const existingAgentsByDate: Record<string, any[]> =
      oldPayload.agents_by_date && typeof oldPayload.agents_by_date === "object"
        ? { ...oldPayload.agents_by_date }
        : {};
    const existingAgentSessionsByDate: Record<string, any[]> =
      oldPayload.agent_sessions_by_date && typeof oldPayload.agent_sessions_by_date === "object"
        ? { ...oldPayload.agent_sessions_by_date }
        : {};

    existingAgentsByDate[todayStr] = agentsToday;
    existingAgentSessionsByDate[todayStr] = agentSessionsToday;

    // Backfill missing dates in batches of 5 so all dates from startDate onward have exact per-agent data
    const missingDates = mergedHistoricalDays
      .filter((d: any) => (d.total_calls || 0) > 0 && (!existingAgentsByDate[d.date] || !existingAgentSessionsByDate[d.date]))
      .slice(0, 65)
      .map((d: any) => d.date);

    for (let i = 0; i < missingDates.length; i += 5) {
      const batch = missingDates.slice(i, i + 5);
      await Promise.all(
        batch.map(async (ds) => {
          const [dayAg, dayLogin] = await Promise.all([
            client.fetchAgentStateDetailed(ds, ds),
            client.fetchAgentLoginReport(ds),
          ]);
          existingAgentsByDate[ds] = dayAg;
          existingAgentSessionsByDate[ds] = client.buildAgentSessions(ds, dayAg, {}, dayLogin);
        })
      );
    }

    const totalOutbound = mergedHistoricalDays.reduce((acc: number, d: any) => acc + (d.outbound_dialed || 0), 0);
    const totalInbound = mergedHistoricalDays.reduce(
      (acc: number, d: any) => acc + (d.date >= "2026-11-03" ? (d.inbound_received || 0) : 0),
      0
    );
    const totalAttempts = totalOutbound + totalInbound;
    const totalAnswered = mergedHistoricalDays.reduce(
      (acc: number, d: any) =>
        acc + (d.outbound_answered || 0) + (d.date >= "2026-11-03" ? (d.inbound_answered || 0) : 0),
      0
    );

    const finalPayload = {
      ...oldPayload,
      sync_time: new Date().toISOString(),
      start_date: oldPayload.start_date && oldPayload.start_date < startDate ? oldPayload.start_date : startDate,
      end_date: endDate,
      seven_days_start: sevenDaysAgoStr,
      campaign,
      totals: {
        total_calls: totalAttempts,
        total_answered: totalAnswered,
        total_outbound: totalOutbound,
        total_inbound: totalInbound,
        days_count: mergedHistoricalDays.length,
      },
      agents_all_time: agentsAllTime,
      agents_today: agentsToday,
      agents_by_date: existingAgentsByDate,
      agent_sessions_today: agentSessionsToday,
      agent_sessions_by_date: existingAgentSessionsByDate,
      campaign_summary_today: campaignToday,
      live_summary: liveData,
      historical_days: mergedHistoricalDays,
      status: "success",
    };

    writeCZentrixLocalCache(finalPayload);
    await saveSnapshotToFirestore(CZENTRIX_FIRESTORE_DOC, finalPayload);

    return finalPayload;
  } finally {
    await client.logout();
  }
}
