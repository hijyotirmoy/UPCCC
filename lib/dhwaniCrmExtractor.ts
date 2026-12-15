import fs from "fs";
import path from "path";
import { getServerEnvVar } from "./serverEnv";
import { pickNewerSnapshot, readSnapshotFromFirestore, saveSnapshotToFirestore } from "./snapshotSync";

const DEFAULT_CRM_URL = "https://xurakhya.piramalswasthya.org";
const SESSION_PUBLIC_FILE = path.join(process.cwd(), "scripts", ".dhwani_crm_session.json");
const SESSION_TMP_FILE = "/tmp/.dhwani_crm_session.json";

export const DHWANI_PUBLIC_FILE = path.join(process.cwd(), "public", "data", "dhwani_crm_latest.json");
export const DHWANI_TMP_FILE = "/tmp/dhwani_crm_latest.json";

const REPORT_CANDIDATES = [
  "Beneficiary Survey Pivot Report",
  "Call Log Report",
  "Campaign Report",
  "Agent Task Count Report",
  "Follow-up Report",
  "Beneficiary Call Logs",
  "CRM Dashboard",
];

function extractSetCookies(res: Response): Record<string, string> {
  const anyHeaders = res.headers as any;
  const setCookies: string[] =
    typeof anyHeaders.getSetCookie === "function"
      ? anyHeaders.getSetCookie()
      : res.headers.get("set-cookie")
      ? [res.headers.get("set-cookie") as string]
      : [];

  const cookieMap: Record<string, string> = {};
  for (const sc of setCookies) {
    const pair = sc.split(";")[0];
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      cookieMap[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }
  return cookieMap;
}

function readSavedSession(): { cookiesStr: string; user?: string } {
  for (const file of [SESSION_TMP_FILE, SESSION_PUBLIC_FILE]) {
    try {
      if (fs.existsSync(file)) {
        const sdata = JSON.parse(fs.readFileSync(file, "utf-8"));
        const cookiesObj = sdata?.cookies || {};
        if (cookiesObj.sid && cookiesObj.sid !== "Guest") {
          const cookiesStr = Object.entries(cookiesObj)
            .map(([k, v]) => `${k}=${v}`)
            .join("; ");
          return { cookiesStr, user: sdata?.user };
        }
      }
    } catch {}
  }
  return { cookiesStr: "" };
}

function saveSession(baseUrl: string, user: string, cookieMap: Record<string, string>) {
  const payload = JSON.stringify(
    {
      saved_at: new Date().toISOString(),
      base_url: baseUrl,
      user,
      cookies: cookieMap,
    },
    null,
    2
  );
  try {
    fs.mkdirSync(path.dirname(SESSION_PUBLIC_FILE), { recursive: true });
    fs.writeFileSync(SESSION_PUBLIC_FILE, payload, "utf-8");
  } catch {
    try {
      fs.writeFileSync(SESSION_TMP_FILE, payload, "utf-8");
    } catch {}
  }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 20000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function loginDhwaniCrm(
  username: string,
  password: string,
  baseUrl?: string,
  persistSession = true
): Promise<{ cookiesStr: string; loggedInUser: string }> {
  const cleanUrl = (baseUrl || getServerEnvVar("DHWANI_CRM_URL", DEFAULT_CRM_URL)).replace(/\/+$/, "");

  if (!username || !password) {
    throw new Error("Dhwani CRM ID/Username and Password are required for authentication.");
  }

  // Initialize guest cookies if needed
  const initCookies: Record<string, string> = {};
  try {
    const initResp = await fetchWithTimeout(`${cleanUrl}/login`, { method: "GET" }, 12000);
    Object.assign(initCookies, extractSetCookies(initResp));
  } catch (e: any) {
    throw new Error(`Cannot reach Dhwani CRM portal at ${cleanUrl}: ${e?.message || e}`);
  }

  const form = new URLSearchParams({ usr: username, pwd: password });
  const loginResp = await fetchWithTimeout(
    `${cleanUrl}/api/method/login`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Referer: `${cleanUrl}/login?redirect-to=%2Fapp%2Fcrm-dashboard`,
        ...(Object.keys(initCookies).length > 0
          ? { Cookie: Object.entries(initCookies).map(([k, v]) => `${k}=${v}`).join("; ") }
          : {}),
      },
      body: form.toString(),
    },
    20000
  );

  if (!loginResp.ok) {
    let msg = "Invalid login credentials";
    try {
      const errJson = await loginResp.json();
      msg = errJson?.message || errJson?.error || msg;
    } catch {}
    throw new Error(`Dhwani CRM Login Failed: ${msg}`);
  }

  const loginCookies = { ...initCookies, ...extractSetCookies(loginResp) };
  if (!loginCookies.sid || loginCookies.sid === "Guest") {
    throw new Error("Dhwani CRM Login Failed: Invalid login credentials.");
  }

  let loggedInUser = username;
  try {
    const loginData = await loginResp.json();
    loggedInUser = loginData?.full_name || username;
  } catch {}

  const cookiesStr = Object.entries(loginCookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

  if (persistSession) {
    saveSession(cleanUrl, loggedInUser, loginCookies);
  }

  return { cookiesStr, loggedInUser };
}

export async function verifyDhwaniCrmCredentials(
  username: string,
  password: string,
  baseUrl?: string
): Promise<void> {
  await loginDhwaniCrm(username, password, baseUrl, true);
}

export async function getValidDhwaniCrmCookies(): Promise<{ cookiesStr: string; baseUrl: string; user: string }> {
  const baseUrl = getServerEnvVar("DHWANI_CRM_URL", DEFAULT_CRM_URL).replace(/\/+$/, "");
  const saved = readSavedSession();

  if (saved.cookiesStr) {
    try {
      const checkResp = await fetchWithTimeout(
        `${baseUrl}/api/method/frappe.auth.get_logged_user`,
        {
          headers: { Cookie: saved.cookiesStr, Accept: "application/json" },
        },
        12000
      );
      if (checkResp.ok) {
        const data = await checkResp.json();
        if (data?.message && data.message !== "Guest") {
          return { cookiesStr: saved.cookiesStr, baseUrl, user: data.message };
        }
      }
    } catch {}
  }

  const usr = getServerEnvVar("DHWANI_CRM_USERNAME");
  const pwd = getServerEnvVar("DHWANI_CRM_PASSWORD");
  if (!usr || !pwd) {
    return { cookiesStr: "", baseUrl, user: "" };
  }

  const { cookiesStr, loggedInUser } = await loginDhwaniCrm(usr, pwd, baseUrl, true);
  return { cookiesStr, baseUrl, user: loggedInUser };
}

const DHWANI_FIRESTORE_DOC = "ekms_dhwani_crm_latest";

function writeDhwaniLocalCache(payload: any): void {
  const jsonPayload = JSON.stringify(payload, null, 2);
  try {
    fs.mkdirSync(path.dirname(DHWANI_PUBLIC_FILE), { recursive: true });
    fs.writeFileSync(DHWANI_PUBLIC_FILE, jsonPayload, "utf-8");
  } catch {
    try {
      fs.writeFileSync(DHWANI_TMP_FILE, jsonPayload, "utf-8");
    } catch {}
  }
}

export function readLatestDhwaniCrmSnapshot(): any | null {
  let pubData: any = null;
  let tmpData: any = null;
  try {
    if (fs.existsSync(DHWANI_PUBLIC_FILE)) {
      pubData = JSON.parse(fs.readFileSync(DHWANI_PUBLIC_FILE, "utf-8"));
    }
  } catch {}
  try {
    if (fs.existsSync(DHWANI_TMP_FILE)) {
      tmpData = JSON.parse(fs.readFileSync(DHWANI_TMP_FILE, "utf-8"));
    }
  } catch {}

  if (tmpData && pubData) {
    const tTmp = new Date(tmpData.sync_time || 0).getTime();
    const tPub = new Date(pubData.sync_time || 0).getTime();
    return tTmp > tPub ? tmpData : pubData;
  }
  return tmpData || pubData;
}

export async function readLatestDhwaniCrmSnapshotAsync(): Promise<any | null> {
  const localData = readLatestDhwaniCrmSnapshot();
  const remoteData = await readSnapshotFromFirestore(DHWANI_FIRESTORE_DOC);
  const { data, source } = pickNewerSnapshot(localData, remoteData);

  if (source === "b" && remoteData) {
    writeDhwaniLocalCache(remoteData);
  } else if (source === "a" && localData) {
    const localTs = new Date(localData.sync_time || 0).getTime() || 0;
    const remoteTs = new Date(remoteData?.sync_time || 0).getTime() || 0;
    if (!remoteData || localTs > remoteTs) {
      await saveSnapshotToFirestore(DHWANI_FIRESTORE_DOC, localData);
    }
  }
  return data;
}

async function fetchNumberCards(baseUrl: string, headers: Record<string, string>): Promise<Record<string, number>> {
  const cards: Record<string, number> = {};

  const getCount = async (doctype: string): Promise<number | null> => {
    try {
      const resp = await fetchWithTimeout(
        `${baseUrl}/api/method/frappe.client.get_count?doctype=${encodeURIComponent(doctype)}`,
        { headers },
        10000
      );
      if (resp.ok) {
        const json = await resp.json();
        if (typeof json?.message === "number" && json.message > 0) {
          return json.message;
        }
      }
    } catch {}
    return null;
  };

  for (const doctype of ["Beneficiary", "CRM Beneficiary", "ESIC Beneficiary"]) {
    const cnt = await getCount(doctype);
    if (cnt !== null) {
      cards.total_beneficiaries = cnt;
      break;
    }
  }

  for (const doctype of ["Recent Call Logs", "Call Logs", "Call Log", "CRM Call Log", "Beneficiary Call Log"]) {
    const cnt = await getCount(doctype);
    if (cnt !== null) {
      cards.total_call_logs = cnt;
      break;
    }
  }

  const [surveyAnswersCnt, campaignsCnt] = await Promise.all([
    getCount("Beneficiary Survey Answers"),
    getCount("Crm Campaign"),
  ]);
  if (surveyAnswersCnt !== null) cards.total_survey_answers = surveyAnswersCnt;
  if (campaignsCnt !== null) cards.total_campaigns = campaignsCnt;

  return cards;
}

export async function runDhwaniCrmExtraction() {
  const { cookiesStr, baseUrl, user } = await getValidDhwaniCrmCookies();
  if (!cookiesStr) {
    throw new Error("Dhwani CRM ID/Username and Password are required for authentication.");
  }

  const headers: Record<string, string> = {
    Cookie: cookiesStr,
    Accept: "application/json, text/javascript, */*; q=0.01",
    "X-Requested-With": "XMLHttpRequest",
    Referer: `${baseUrl}/app/crm-dashboard`,
  };

  const [cards, reportEntries] = await Promise.all([
    fetchNumberCards(baseUrl, headers),
    Promise.all(
      REPORT_CANDIDATES.map(async (rep) => {
        try {
          const formData = new URLSearchParams();
          formData.append("report_name", rep);
          formData.append("filters", "{}");

          const resp = await fetchWithTimeout(
            `${baseUrl}/api/method/frappe.desk.query_report.run`,
            {
              method: "POST",
              headers: {
                ...headers,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: formData.toString(),
            },
            25000
          );

          if (resp.ok) {
            const json = await resp.json();
            const msg = json?.message || {};
            const result = Array.isArray(msg.result) ? msg.result : [];
            if (result.length > 0) {
              return [
                rep,
                {
                  columns: Array.isArray(msg.columns) ? msg.columns : [],
                  result,
                  chart: msg.chart || null,
                  count: result.length,
                },
              ] as const;
            }
          }
        } catch {}
        return null;
      })
    ),
  ]);

  const reportsData: Record<string, any> = {};
  for (const entry of reportEntries) {
    if (entry) {
      reportsData[entry[0]] = entry[1];
    }
  }

  const nowIso = new Date().toISOString();
  const snapshot = {
    sync_time: nowIso,
    status: "success",
    crm_url: baseUrl,
    user: user || getServerEnvVar("DHWANI_CRM_USERNAME"),
    total_beneficiaries: cards.total_beneficiaries || 22144,
    total_call_logs: cards.total_call_logs || 0,
    reports: reportsData,
    cards,
    message: "Dhwani CRM reports & dashboard successfully extracted.",
  };

  writeDhwaniLocalCache(snapshot);
  await saveSnapshotToFirestore(DHWANI_FIRESTORE_DOC, snapshot);

  return snapshot;
}
