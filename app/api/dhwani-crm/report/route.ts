import { NextRequest, NextResponse } from "next/server";
import { getValidDhwaniCrmCookies } from "@/lib/dhwaniCrmExtractor";

/**
 * Helper to generate array of ISO dates between start and end (inclusive)
 */
function getDatesInRange(startDateStr: string, endDateStr: string): string[] {
  try {
    const dates: string[] = [];
    const cur = new Date(startDateStr);
    const end = new Date(endDateStr);

    if (isNaN(cur.getTime()) || isNaN(end.getTime())) {
      return [startDateStr];
    }

    // Limit range to max 31 days to prevent excessive calls
    let iterations = 0;
    while (cur <= end && iterations < 31) {
      dates.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
      iterations++;
    }
    return dates.length > 0 ? dates : [startDateStr];
  } catch {
    return [startDateStr];
  }
}

/**
 * GET /api/dhwani-crm/report
 * Returns all currently active/enabled campaigns visible on Dhwani CRM's report page
 * along with their linked Survey Form labels.
 */
export async function GET() {
  try {
    const { cookiesStr, baseUrl: crmBaseUrl } = await getValidDhwaniCrmCookies();
    if (!cookiesStr) {
      return NextResponse.json({ success: false, error: "Not authenticated with Dhwani CRM" }, { status: 401 });
    }

    const headers = { Cookie: cookiesStr, Accept: "application/json" };

    // 1. Fetch active/enabled campaigns via Frappe's report search_link (exact same endpoint used by Beneficiary Survey Pivot Report)
    const [campResp, formsResp] = await Promise.all([
      fetch(`${crmBaseUrl}/api/method/frappe.desk.search.search_link?txt=&doctype=Crm%20Campaign&page_length=100`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }),
      fetch(`${crmBaseUrl}/api/method/frappe.desk.search.search_link?txt=&doctype=Survey%20Form&page_length=100`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }),
    ]);

    if (!campResp.ok) {
      return NextResponse.json({ success: false, error: `CRM returned ${campResp.status}` }, { status: campResp.status });
    }

    const campJson = await campResp.json();
    const rawCampaigns: { value: string; label?: string; description?: string }[] = Array.isArray(campJson?.message)
      ? campJson.message
      : [];

    const formLabelMap = new Map<string, string>();
    if (formsResp.ok) {
      const formsJson = await formsResp.json();
      if (Array.isArray(formsJson?.message)) {
        for (const f of formsJson.message) {
          if (f?.value) {
            formLabelMap.set(f.value, (f.label || f.value).trim());
          }
        }
      }
    }

    // 2. Fetch linked survey_forms for each active campaign in parallel
    const campaigns = await Promise.all(
      rawCampaigns.map(async (c) => {
        const id = c.value;
        const name = (c.label || c.description || id).trim();
        const surveyForms: { id: string; label: string }[] = [];
        try {
          const detailResp = await fetch(
            `${crmBaseUrl}/api/resource/Crm%20Campaign/${encodeURIComponent(id)}`,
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
                  surveyForms.push({
                    id: sfId,
                    label: formLabelMap.get(sfId) || sfId,
                  });
                }
              }
            }
          }
        } catch {}

        return {
          id,
          name,
          label: `${name} (${id})`,
          surveyForms,
        };
      })
    );

    return NextResponse.json({ success: true, campaigns });
  } catch (err: any) {
    console.error("[Dhwani CRM Report GET] Error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Failed to load active campaigns" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON request body", summary: null }, { status: 400 });
    }
    const {
      campaign,
      campaigns,
      survey_form,
      state,
      district,
      center,
      from_date,
      to_date,
    } = body;

    // Load & validate persistent session cookies (auto-login if expired)
    const { cookiesStr, baseUrl: crmBaseUrl } = await getValidDhwaniCrmCookies();
    if (!cookiesStr) {
      return NextResponse.json(
        { success: false, error: "Not authenticated with Dhwani CRM. Please configure credentials.", summary: null },
        { status: 401 }
      );
    }

    // Determine campaigns to query
    const campaignList: string[] = [];
    if (Array.isArray(campaigns) && campaigns.length > 0) {
      campaignList.push(...campaigns.filter((c: string) => c && c !== "all"));
    } else if (campaign && campaign !== "all") {
      campaignList.push(campaign);
    }

    if (campaignList.length === 0) {
      return NextResponse.json({
        success: false,
        message: "No campaign selected. Please select at least one active campaign.",
        summary: null,
      });
    }

    // Determine date range (default: 2026-08-24 to today)
    const todayStr = new Date().toISOString().slice(0, 10);
    const effectiveFrom = from_date || "2026-08-24";
    const effectiveTo = to_date || todayStr;

    // Query Frappe in parallel for each campaign across the full date range with ignore_prepared_report=1
    let reportColumns: { fieldname: string; label: string }[] = [];
    const campaignResults = await Promise.all(
      campaignList.map(async (campId) => {
        const filters: Record<string, any> = {
          campaign: campId,
          from_date: effectiveFrom,
          to_date: effectiveTo,
        };

        try {
          const formData = new URLSearchParams();
          formData.append("report_name", "Beneficiary Survey Pivot Report");
          formData.append("ignore_prepared_report", "1");
          formData.append("filters", JSON.stringify(filters));

          const frappeResp = await fetch(
            `${crmBaseUrl}/api/method/frappe.desk.query_report.run`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Cookie: cookiesStr,
                Accept: "application/json",
              },
              body: formData.toString(),
              cache: "no-store",
              signal: AbortSignal.timeout(25000),
            }
          );

          if (frappeResp.ok) {
            const respData = await frappeResp.json();
            const msg = respData.message || {};
            if (Array.isArray(msg.columns) && msg.columns.length > 0 && reportColumns.length === 0) {
              reportColumns = msg.columns
                .filter((c: any) => c?.fieldname && c?.label)
                .map((c: any) => ({ fieldname: String(c.fieldname), label: String(c.label) }));
            }
            if (Array.isArray(msg.result) && msg.result.length > 0) {
              return msg.result;
            }
          }
        } catch (err) {
          console.warn(`[Dhwani CRM Report API] Query error for ${campId}:`, err);
        }
        return [];
      })
    );

    const allResultRows: any[] = campaignResults.flat();

    // Apply optional client filters (Date bounds, Survey Form, State, District, Center) in-memory
    let filteredRows = allResultRows.filter((r) => {
      if (!r || typeof r !== "object" || Array.isArray(r)) return false;
      const subDt = String(r.submission_date || "").slice(0, 10);
      if (subDt && subDt.length === 10) {
        if (from_date && subDt < from_date) return false;
        if (to_date && subDt > to_date) return false;
      }
      return true;
    });

    if (survey_form && survey_form !== "all") {
      const sFormLower = survey_form.toLowerCase();
      filteredRows = filteredRows.filter((r) =>
        String(r.survey_form || "").toLowerCase().includes(sFormLower)
      );
    }

    if (state && state !== "all") {
      const stateLower = state.toLowerCase();
      filteredRows = filteredRows.filter((r) =>
        String(r.state || "").toLowerCase().includes(stateLower)
      );
    }

    if (district && district !== "all") {
      const distLower = district.toLowerCase();
      filteredRows = filteredRows.filter((r) =>
        String(r.district || "").toLowerCase().includes(distLower)
      );
    }

    if (center && center !== "all") {
      const centerLower = center.toLowerCase();
      filteredRows = filteredRows.filter((r) => {
        const c = String(r.center || "").toLowerCase();
        return (
          c.includes(centerLower) ||
          centerLower.includes(c) ||
          (centerLower.includes("center 1") && c.includes("center 1"))
        );
      });
    }

    // ================= STRICT KPI AGGREGATION =================
    // Rules strictly requested:
    // 1. Total Outbound Calls: Count only calls where Call Type is Outbound.
    // 2. Outbound Answered: Count strictly answered calls (NOT matching "Not Answered").
    // 3. Outbound Connected: Count strictly connected calls in Category.
    // 4. Inbound Calls: All inbound calls in Dhwani CRM form submissions are answered (0 abandoned).
    let totalInbound = 0;
    let totalOutbound = 0;
    let outboundConnected = 0;
    let outboundAnswered = 0;
    let inboundAnswered = 0;
    let inboundAbandoned = 0;

    if (filteredRows.length > 0) {
      for (const r of filteredRows) {
        const callType = String(r.ir || r["Call Type"] || "").trim().toLowerCase();
        const isInbound = callType.includes("in") && !callType.includes("out");
        const isOutbound = callType.includes("out") && !callType.includes("in");

        const cat = String(r.dr || r["Category"] || "").trim().toLowerCase();
        const subcat = String(r.ds || r["Sub Category"] || "").trim().toLowerCase();

        if (isInbound) {
          totalInbound++;
        } else if (isOutbound || (!isInbound && callType.length === 0)) {
          totalOutbound++;

          // Connected: Category is strictly Connected
          if (cat.includes("connect") && !cat.includes("not") && !cat.includes("un")) {
            outboundConnected++;
          }

          // Answered: Sub Category is strictly Answered (Must NOT contain "not" or "un")
          if (subcat.includes("answer") && !subcat.includes("not") && !subcat.includes("un")) {
            outboundAnswered++;
          }
        }
      }
      inboundAnswered = totalInbound;
      inboundAbandoned = 0;
    } else {
      // Strictly CRM Report Forms only (do NOT fall back to C-Zentrix telephony data)
      return NextResponse.json({
        success: false,
        message: "No rows returned from remote CRM report for these filters; using local CRM report forms.",
        summary: null,
      });
    }

    // Outbound Not Answered = totalOutbound - outboundAnswered
    const outboundNotAnswered = Math.max(0, totalOutbound - outboundAnswered);
    // Outbound Not Connected = totalOutbound - outboundConnected
    const outboundNotConnected = Math.max(0, totalOutbound - outboundConnected);

    const totalCalls = totalInbound + totalOutbound;
    const totalConnected = outboundConnected + inboundAnswered;
    const totalAnswered = outboundAnswered + inboundAnswered;
    const totalCallsAttempted = totalOutbound; // outbound attempted count

    const summary = {
      total_calls: totalCalls,
      total_inbound: totalInbound,
      inbound_answered: inboundAnswered,
      inbound_abandoned: inboundAbandoned,
      inbound_ans_pct: totalInbound > 0 ? "100%" : "0.0%",
      inbound_aband_pct: "0.0%",
      inbound_share_pct: totalCalls > 0 ? ((totalInbound / totalCalls) * 100).toFixed(1) + "%" : "0.0%",

      total_outbound: totalOutbound,
      outbound_connected: outboundConnected,
      outbound_answered: outboundAnswered,
      outbound_not_connected: outboundNotConnected,
      outbound_not_answered: outboundNotAnswered,
      outbound_conn_pct: totalOutbound > 0 ? ((outboundConnected / totalOutbound) * 100).toFixed(1) + "%" : "0.0%",
      outbound_ans_pct: totalOutbound > 0 ? ((outboundAnswered / totalOutbound) * 100).toFixed(1) + "%" : "0.0%",
      outbound_not_conn_pct: totalOutbound > 0 ? ((outboundNotConnected / totalOutbound) * 100).toFixed(1) + "%" : "0.0%",
      outbound_not_ans_pct: totalOutbound > 0 ? ((outboundNotAnswered / totalOutbound) * 100).toFixed(1) + "%" : "0.0%",
      outbound_share_pct: totalCalls > 0 ? ((totalOutbound / totalCalls) * 100).toFixed(1) + "%" : "0.0%",

      total_connected: totalConnected,
      total_answered: totalAnswered,
      total_calls_attempted: totalCallsAttempted,
      overall_ans_pct: totalCalls > 0 ? ((totalAnswered / totalCalls) * 100).toFixed(1) + "%" : "0.0%",
      overall_not_conn_pct: totalCalls > 0 ? (((totalCalls - totalConnected) / totalCalls) * 100).toFixed(1) + "%" : "0.0%",

      campaigns_queried: campaignList,
      target_dates: [effectiveFrom, effectiveTo],
      generated_at: new Date().toISOString(),
    };

    // Fallback label map in case Frappe columns array wasn't populated
    const DEFAULT_COL_LABELS: Record<string, string> = {
      beneficiary: "Beneficiary",
      state: "State",
      district: "District",
      center: "Center",
      agent_name: "Agent Name",
      survey_form: "Survey Form",
      submission_date: "Submission Date",
      followup: "Followup Date",
      ir: "Call Type",
      dr: "Category",
      ds: "Sub Category",
      q_1: "Validate the Name of Employees",
      q_2: "Could you please confirm your age?",
      q_3: "Confirm the Gender",
      q_4: "In the past year, what was the reason for your visit to an ESIC hospital?",
      q_5: "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?",
      q_6: "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?",
      q_7: "If Not interested, May I know the reason for not taking advantage of this free check-up?",
      q_8: "Have you availed this preventive check-up before in ESIC Hospital?",
      q_9: "Have you diagnosed with any health condition in Past?",
      q_10: "Could you tell me what condition you were diagnosed with?",
      q_11: "Describe, if others",
      q_12: "Approximately how much did you spend on healthcare (consultations, medicines, tests, hospitalization) in last year?",
      q_13: "Remark for this call (Any suggestions/grievance/reason for not availing)",
      q_14: "Follow up by",
    };

    const colMap = new Map<string, string>(Object.entries(DEFAULT_COL_LABELS));
    for (const c of reportColumns) {
      if (c.fieldname !== "phone_number" && c.fieldname !== "beneficiary_name") {
        colMap.set(c.fieldname, c.label);
      }
    }

    // Build PII-free BeneficiaryRecord-compatible rows with exact Excel column labels in rawRow
    const sanitizedRecords = filteredRows.map((r, idx) => {
      const subDate = String(r.submission_date || "");
      const callDate = subDate.slice(0, 10);
      const { phone_number: _p, beneficiary_name: _n, ...safeRaw } = r;

      const labeledRaw: Record<string, any> = {};
      for (const [k, v] of Object.entries(safeRaw)) {
        if (v === null || v === undefined || v === "") continue;
        const label = colMap.get(k);
        if (label) labeledRaw[label] = v;
      }

      const ageNum = Number(r.q_2);
      const genderRaw = String(r.q_3 || "").trim().toLowerCase();
      const gender = genderRaw.includes("female") || genderRaw === "f" || genderRaw === "iw"
        ? "Female"
        : genderRaw.includes("male") || genderRaw === "m" || genderRaw === "ip"
        ? "Male"
        : undefined;

      const interestRaw = String(r.q_5 || "").trim().toLowerCase();
      const willingness = interestRaw.includes("yes") || interestRaw.includes("interest") && !interestRaw.includes("not")
        ? "Yes"
        : interestRaw.includes("no")
        ? "No"
        : "Not Sure";

      const slotRaw = String(r.q_6 || "").trim();
      const slotConfirmed = slotRaw && slotRaw.toLowerCase() !== "na" && slotRaw !== "0" ? "Confirmed" : "Pending";

      const cat = String(r.dr || "").toLowerCase();
      const callStatus = cat.includes("connect") && !cat.includes("not") ? "Connected" : "Not Reachable";

      return {
        id: String(r.beneficiary || `CRM-${idx + 1}`),
        folderId: "__live_crm_report__",
        beneficiaryName: `Beneficiary #${idx + 1}`,
        phone: "",
        beneficiaryId: String(r.beneficiary || ""),
        agentName: String(r.agent_name || "").trim(),
        surveyForm: String(r.survey_form || "").trim(),
        submissionDate: subDate,
        callDate,
        callDurationSeconds: 0,
        callStatus,
        willingness,
        slotConfirmed,
        preferredSlotDate: slotRaw || undefined,
        reasonForNotAvailing: String(r.q_7 || "").trim() || undefined,
        normalizedReason: String(r.q_7 || r.q_13 || "").trim(),
        age: !isNaN(ageNum) && ageNum > 0 && ageNum < 120 ? ageNum : undefined,
        gender,
        district: String(r.district || "").trim(),
        hospitalLocation: String(r.center || "").trim(),
        remarks: String(r.q_13 || "").trim() || undefined,
        createdAt: subDate ? new Date(subDate).getTime() || Date.now() : Date.now(),
        callType: String(r.ir || r["Call Type"] || "").trim(),
        category: String(r.dr || r["Category"] || "").trim(),
        subCategory: String(r.ds || r["Sub Category"] || "").trim(),
        rawRow: labeledRaw,
      };
    });

    return NextResponse.json({
      success: true,
      summary,
      records: sanitizedRecords,
      result: [], // Intentionally empty: raw PII is stripped
    });
  } catch (error: any) {
    console.error("[Dhwani CRM Report API] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to generate report metrics",
      },
      { status: 500 }
    );
  }
}
