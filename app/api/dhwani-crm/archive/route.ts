import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getValidDhwaniCrmCookies } from "@/lib/dhwaniCrmExtractor";
import { pickNewerSnapshot, readSnapshotFromFirestore, saveSnapshotToFirestore } from "@/lib/snapshotSync";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const ARCHIVE_PUBLIC_FILE = path.join(process.cwd(), "public", "data", "dhwani_crm_reports_archive.json");
const ARCHIVE_TMP_FILE = "/tmp/dhwani_crm_reports_archive.json";
const ARCHIVE_FIRESTORE_DOC = "ekms_dhwani_crm_reports_archive";
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

export interface ArchivedReportFormRow {
  key: string;
  date: string;
  submission_date: string;
  followup_date: string;
  campaign_id: string;
  campaign_name: string;
  survey_form: string;
  agent_name: string;
  call_type: string;
  category: string;
  sub_category: string;
  state: string;
  district: string;
  center: string;
  employer: string;
  beneficiary_type: string;
  beneficiary_ref: string;
  details?: Record<string, string>;
}

export interface ArchivedCampaignItem {
  id: string;
  name: string;
  status: string;
  is_active: boolean;
  beneficiary_count: number;
  forms_count: number;
  survey_forms: { id: string; label: string }[];
}

export interface DayWiseFormSummary {
  date: string;
  total_forms: number;
  inbound_forms: number;
  outbound_forms: number;
  campaigns: Record<string, number>;
  survey_forms: Record<string, number>;
  agents: Record<string, number>;
}

export interface DhwaniReportsArchive {
  sync_time: string;
  active_campaigns: ArchivedCampaignItem[];
  all_campaigns: ArchivedCampaignItem[];
  forms: ArchivedReportFormRow[];
  day_wise: DayWiseFormSummary[];
}

function readLocalArchive(): DhwaniReportsArchive | null {
  for (const file of [ARCHIVE_TMP_FILE, ARCHIVE_PUBLIC_FILE]) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, "utf-8"));
      }
    } catch {}
  }
  return null;
}

function writeLocalArchive(data: DhwaniReportsArchive) {
  const payload = JSON.stringify(data);
  if (!IS_SERVERLESS) {
    try {
      const dir = path.dirname(ARCHIVE_PUBLIC_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(ARCHIVE_PUBLIC_FILE, payload, "utf-8");
    } catch {}
  }
  try {
    fs.writeFileSync(ARCHIVE_TMP_FILE, payload, "utf-8");
  } catch {}
}

async function readArchiveAsync(): Promise<DhwaniReportsArchive | null> {
  const localData = readLocalArchive();
  const cloudData = await readSnapshotFromFirestore(ARCHIVE_FIRESTORE_DOC);
  const { data: picked, source } = pickNewerSnapshot(localData, cloudData);
  if (picked && source === "b") {
    writeLocalArchive(picked);
  }
  return picked;
}

function buildDayWiseSummary(forms: ArchivedReportFormRow[]): DayWiseFormSummary[] {
  const dayMap = new Map<string, DayWiseFormSummary>();

  for (const f of forms) {
    const d = f.date || "Unknown";
    if (!dayMap.has(d)) {
      dayMap.set(d, {
        date: d,
        total_forms: 0,
        inbound_forms: 0,
        outbound_forms: 0,
        campaigns: {},
        survey_forms: {},
        agents: {},
      });
    }
    const entry = dayMap.get(d)!;
    entry.total_forms++;
    const ct = (f.call_type || "").toLowerCase();
    if (ct.includes("in") && !ct.includes("out")) {
      entry.inbound_forms++;
    } else if (ct.includes("out") && !ct.includes("in")) {
      entry.outbound_forms++;
    }

    const campLabel = f.campaign_name || f.campaign_id || "General";
    entry.campaigns[campLabel] = (entry.campaigns[campLabel] || 0) + 1;

    const sfLabel = f.survey_form || "Other Form";
    entry.survey_forms[sfLabel] = (entry.survey_forms[sfLabel] || 0) + 1;

    const agLabel = f.agent_name || "Unassigned";
    entry.agents[agLabel] = (entry.agents[agLabel] || 0) + 1;
  }

  return Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function normalizePivotRow(
  r: Record<string, any>,
  columns: { fieldname: string; label: string }[],
  campaignId: string,
  campaignName: string
): ArchivedReportFormRow | null {
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;

  const subDate = String(r.submission_date || r["Submission Date"] || "").trim();
  const dateOnly = subDate.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(subDate) ? subDate.slice(0, 10) : "";
  if (!dateOnly) return null;

  const surveyForm = String(r.survey_form || r["Survey Form"] || "").trim();
  const agentName = String(r.agent_name || r["Agent Name"] || "").trim();
  const beneficiaryRef = String(r.beneficiary || r["Beneficiary"] || "").trim();
  const callType = String(r.ir || r["Call Type"] || "").trim();
  const category = String(r.dr || r["Category"] || "").trim();
  const subCategory = String(r.ds || r["Sub Category"] || "").trim();
  const state = String(r.state || r["State"] || "").trim();
  const district = String(r.district || r["District"] || "").trim();
  const center = String(r.center || r["Center"] || "").trim();
  const employer = String(r.employer_name || r.employer || r["Employer Name"] || "").trim();
  const followupDate = String(r.followup_date || r.follow_up_date || r["Followup Date"] || "").trim();
  const beneficiaryType = String(r.q_1 || r["Beneficiary Type"] || "").trim();

  const skipLabels = [
    "mobile",
    "phone",
    "contact",
    "beneficiary name",
    "ip name",
    "patient name",
    "name",
  ];
  const details: Record<string, string> = {};
  for (const col of columns) {
    const val = r[col.fieldname];
    if (val === undefined || val === null || String(val).trim() === "") continue;
    const lblLower = col.label.toLowerCase();
    if (skipLabels.some((s) => lblLower === s || lblLower.includes("mobile") || lblLower.includes("phone"))) {
      continue;
    }
    if (
      [
        "state",
        "district",
        "center",
        "agent name",
        "survey form",
        "submission date",
        "call type",
        "category",
        "sub category",
        "beneficiary",
      ].includes(lblLower)
    ) {
      continue;
    }
    details[col.label] = String(val).trim();
  }

  const key = `${dateOnly}|${subDate}|${campaignId}|${surveyForm}|${agentName}|${beneficiaryRef}`;

  return {
    key,
    date: dateOnly,
    submission_date: subDate,
    followup_date: followupDate,
    campaign_id: campaignId,
    campaign_name: campaignName,
    survey_form: surveyForm,
    agent_name: agentName,
    call_type: callType,
    category,
    sub_category: subCategory,
    state,
    district,
    center,
    employer,
    beneficiary_type: beneficiaryType,
    beneficiary_ref: beneficiaryRef,
    details,
  };
}

export async function GET(req: NextRequest) {
  try {
    const archive = await readArchiveAsync();
    if (!archive) {
      return NextResponse.json({
        success: true,
        data: {
          sync_time: null,
          active_campaigns: [],
          all_campaigns: [],
          forms: [],
          day_wise: [],
        },
      });
    }

    const { searchParams } = new URL(req.url);
    const filterDate = searchParams.get("date");
    if (filterDate) {
      const forms = (archive.forms || []).filter((f) => f.date === filterDate);
      return NextResponse.json({
        success: true,
        data: {
          ...archive,
          forms,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: archive,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load CRM archive" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const existingArchive = (await readArchiveAsync()) || {
      sync_time: "",
      active_campaigns: [],
      all_campaigns: [],
      forms: [],
      day_wise: [],
    };

    const { cookiesStr, baseUrl: crmBaseUrl } = await getValidDhwaniCrmCookies();
    if (!cookiesStr) {
      return NextResponse.json(
        {
          success: false,
          error: "Not authenticated with Dhwani CRM. Please configure credentials in Settings.",
          data: existingArchive,
        },
        { status: 401 }
      );
    }

    const headers: Record<string, string> = {
      Cookie: cookiesStr,
      Accept: "application/json",
    };

    // 1. Fetch Active Campaigns + Survey Forms + All Campaigns + Campaign Report in parallel
    const campReportForm = new URLSearchParams();
    campReportForm.append("report_name", "Campaign Report");
    campReportForm.append("filters", "{}");

    const [activeCampResp, formsResp, allCampResp, campReportResp] = await Promise.all([
      fetch(`${crmBaseUrl}/api/method/frappe.desk.search.search_link?txt=&doctype=Crm%20Campaign&page_length=100`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }).catch(() => null),
      fetch(`${crmBaseUrl}/api/method/frappe.desk.search.search_link?txt=&doctype=Survey%20Form&page_length=100`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }).catch(() => null),
      fetch(
        `${crmBaseUrl}/api/resource/Crm%20Campaign?fields=${encodeURIComponent(
          JSON.stringify(["name", "campaign_name", "status", "disabled"])
        )}&limit_page_length=200`,
        {
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        }
      ).catch(() => null),
      fetch(`${crmBaseUrl}/api/method/frappe.desk.query_report.run`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
        body: campReportForm.toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }).catch(() => null),
    ]);

    const formLabelMap = new Map<string, string>();
    if (formsResp?.ok) {
      const fJson = await formsResp.json();
      if (Array.isArray(fJson?.message)) {
        for (const f of fJson.message) {
          if (f?.value) formLabelMap.set(f.value, (f.label || f.value).trim());
        }
      }
    }

    const activeRawList: { value: string; label?: string; description?: string }[] = [];
    if (activeCampResp?.ok) {
      const cJson = await activeCampResp.json();
      if (Array.isArray(cJson?.message)) activeRawList.push(...cJson.message);
    }
    const activeIdSet = new Set(activeRawList.map((c) => c.value));

    // Parse Campaign Report counts by campaign name/id
    const reportStatsByCamp = new Map<string, { beneficiaries: number; forms: number; states: Set<string>; centers: Set<string> }>();
    if (campReportResp?.ok) {
      const crJson = await campReportResp.json();
      const rows = Array.isArray(crJson?.message?.result) ? crJson.message.result : [];
      for (const r of rows) {
        if (!r || typeof r !== "object" || Array.isArray(r)) continue;
        const cName = String(r.campaign_name || r.campaign || r["Campaign Name"] || "").trim();
        if (!cName) continue;
        const prev = reportStatsByCamp.get(cName) || {
          beneficiaries: 0,
          forms: 0,
          states: new Set<string>(),
          centers: new Set<string>(),
        };
        prev.beneficiaries += Number(r.num_beneficiaries ?? r.no_of_beneficiary ?? r.beneficiaries ?? r["No. of Beneficiary"] ?? 0) || 0;
        prev.forms += Number(r.num_forms ?? r.no_of_forms ?? r.forms ?? r["No. of Forms"] ?? 0) || 0;
        if (r.state) prev.states.add(String(r.state).trim());
        if (r.center) prev.centers.add(String(r.center).trim());
        reportStatsByCamp.set(cName, prev);
      }
    }

    // Build All Campaigns list (from Crm Campaign doctype + active search_link + Campaign Report)
    const allCampRaw: any[] = [];
    if (allCampResp?.ok) {
      const acJson = await allCampResp.json();
      if (Array.isArray(acJson?.data)) allCampRaw.push(...acJson.data);
    }

    const campMetaMap = new Map<string, { id: string; name: string; status: string; is_active: boolean }>();
    const seenCampNames = new Set<string>();
    for (const c of allCampRaw) {
      const id = String(c.name || "").trim();
      if (!id) continue;
      const name = String(c.campaign_name || id).trim();
      const disabled = Boolean(c.disabled);
      const status = String(c.status || (disabled ? "Inactive" : activeIdSet.has(id) ? "Active" : "Completed")).trim();
      const isActive = activeIdSet.has(id) || (!disabled && status.toLowerCase() === "active");
      campMetaMap.set(id, { id, name, status, is_active: isActive });
      seenCampNames.add(name.toLowerCase());
    }
    for (const c of activeRawList) {
      const id = String(c.value || "").trim();
      if (!id) continue;
      const existing = campMetaMap.get(id);
      const name = (c.label || c.description || existing?.name || id).trim();
      campMetaMap.set(id, {
        id,
        name,
        status: existing?.status || "Active",
        is_active: true,
      });
      seenCampNames.add(name.toLowerCase());
    }
    for (const cName of Array.from(reportStatsByCamp.keys())) {
      if (!seenCampNames.has(cName.toLowerCase())) {
        campMetaMap.set(cName, {
          id: cName,
          name: cName,
          status: "Completed",
          is_active: false,
        });
        seenCampNames.add(cName.toLowerCase());
      }
    }

    // Fetch linked survey forms for active campaigns (and top campaigns)
    const campaignItems: ArchivedCampaignItem[] = await Promise.all(
      Array.from(campMetaMap.values()).map(async (meta) => {
        const surveyForms: { id: string; label: string }[] = [];
        try {
          const detailResp = await fetch(
            `${crmBaseUrl}/api/resource/Crm%20Campaign/${encodeURIComponent(meta.id)}`,
            { headers, cache: "no-store", signal: AbortSignal.timeout(15000) }
          );
          if (detailResp.ok) {
            const detailJson = await detailResp.json();
            const rawForms = detailJson?.data?.survey_forms;
            if (Array.isArray(rawForms)) {
              const seen = new Set<string>();
              for (const sf of rawForms) {
                const sfId = sf?.survey_forms;
                if (sfId && !seen.has(sfId)) {
                  seen.add(sfId);
                  surveyForms.push({ id: sfId, label: formLabelMap.get(sfId) || sfId });
                }
              }
            }
          }
        } catch {}

        const stats = reportStatsByCamp.get(meta.name) || reportStatsByCamp.get(meta.id) || { beneficiaries: 0, forms: 0 };
        return {
          id: meta.id,
          name: meta.name,
          status: meta.status,
          is_active: meta.is_active,
          beneficiary_count: stats.beneficiaries,
          forms_count: stats.forms,
          survey_forms: surveyForms,
        };
      })
    );

    const activeCampaigns = campaignItems.filter((c) => c.is_active);
    const allCampaigns = campaignItems.sort((a, b) => Number(b.is_active) - Number(a.is_active) || b.forms_count - a.forms_count);

    // 2. Fetch Beneficiary Survey Pivot Report rows for active campaigns
    const todayStr = new Date().toISOString().slice(0, 10);
    const hasExistingForms = Array.isArray(existingArchive.forms) && existingArchive.forms.length > 0;
    const defaultFrom = hasExistingForms
      ? new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : "2026-08-24";
    const fromDate = body?.from_date || defaultFrom;
    const toDate = body?.to_date || todayStr;

    const targetCampaigns = activeCampaigns.length > 0 ? activeCampaigns : allCampaigns.slice(0, 10);
    const formsMap = new Map<string, ArchivedReportFormRow>();
    for (const oldRow of existingArchive.forms || []) {
      if (oldRow?.key) formsMap.set(oldRow.key, oldRow);
    }

    await Promise.all(
      targetCampaigns.map(async (camp) => {
        try {
          const fd = new URLSearchParams();
          fd.append("report_name", "Beneficiary Survey Pivot Report");
          fd.append("ignore_prepared_report", "1");
          fd.append(
            "filters",
            JSON.stringify({
              campaign: camp.id,
              from_date: fromDate,
              to_date: toDate,
            })
          );

          const resp = await fetch(`${crmBaseUrl}/api/method/frappe.desk.query_report.run`, {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
            body: fd.toString(),
            cache: "no-store",
            signal: AbortSignal.timeout(25000),
          });

          if (!resp.ok) return;
          const json = await resp.json();
          const msg = json?.message || {};
          const columns: { fieldname: string; label: string }[] = Array.isArray(msg.columns)
            ? msg.columns
                .filter((c: any) => c?.fieldname && c?.label)
                .map((c: any) => ({ fieldname: String(c.fieldname), label: String(c.label) }))
            : [];
          const rows: any[] = Array.isArray(msg.result) ? msg.result : [];

          for (const r of rows) {
            const norm = normalizePivotRow(r, columns, camp.id, camp.name);
            if (norm) {
              formsMap.set(norm.key, norm);
            }
          }
        } catch (err) {
          console.warn(`[Dhwani Archive] Failed pivot fetch for ${camp.id}:`, err);
        }
      })
    );

    const mergedForms = Array.from(formsMap.values()).sort((a, b) =>
      b.submission_date.localeCompare(a.submission_date)
    );
    const dayWise = buildDayWiseSummary(mergedForms);

    const nextArchive: DhwaniReportsArchive = {
      sync_time: new Date().toISOString(),
      active_campaigns: activeCampaigns,
      all_campaigns: allCampaigns,
      forms: mergedForms,
      day_wise: dayWise,
    };

    writeLocalArchive(nextArchive);
    await saveSnapshotToFirestore(ARCHIVE_FIRESTORE_DOC, nextArchive);

    return NextResponse.json({
      success: true,
      data: nextArchive,
      message: `Synced ${mergedForms.length} form records across ${dayWise.length} days (${activeCampaigns.length} active / ${allCampaigns.length} total campaigns).`,
    });
  } catch (error: any) {
    console.error("[Dhwani Archive POST] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to sync Dhwani CRM archive" },
      { status: 500 }
    );
  }
}
