import * as XLSX from "xlsx";
import { BeneficiaryRecord, SurveyFolder } from "./types";
import { KpiCardConfig } from "./dashboardLayout";
import { getUniqueBeneficiaryId } from "@/components/charts/CampaignOutcomesBar";
import { isStrictAnswered, isStrictConnected } from "@/components/charts/CallFunnelKPI";
import { CANONICAL_REASONS, normalizeReasonForNotAvailing } from "./dataNormalizer";
import {
  getCanonicalReasonCategory,
  extractAgentName,
} from "@/components/charts/AgentReasonBreakdownBar";
import { categorizeWillingnessFromColumn } from "@/components/charts/AgentWillingnessBreakdownBar";

export interface DashboardExportOptions {
  records: BeneficiaryRecord[];
  kpiCards?: KpiCardConfig[];
  manualVisitedCount?: number;
  folderName?: string;
  startDate?: string;
  endDate?: string;
}

/**
 * 1. Export active dashboard metrics, re-attempt breakdown, willingness, and sanitized records to multi-tab Excel
 */
export function exportDashboardToExcel(options: DashboardExportOptions): void {
  const {
    records,
    kpiCards = [],
    manualVisitedCount = 0,
    folderName = "All Folders",
    startDate,
    endDate,
  } = options;

  const dateFilterLabel =
    startDate && endDate
      ? `${startDate} to ${endDate}`
      : startDate
      ? `From ${startDate}`
      : endDate
      ? `Up to ${endDate}`
      : "All Available Dates";

  const workbook = XLSX.utils.book_new();

  // --- SHEET 1: Executive KPI Overview ---
  const beneficiaryMap = new Map<string, BeneficiaryRecord[]>();
  let totalCallsAttempted = records.length;
  let totalConnectedCount = 0;
  let totalQualifiedCount = 0;
  let totalBookingsCount = 0;
  const uniqueAttemptedSet = new Set<string>();
  const uniqueConnectedSet = new Set<string>();

  records.forEach((r) => {
    const id = getUniqueBeneficiaryId(r);
    if (id) uniqueAttemptedSet.add(id);
    const existing = beneficiaryMap.get(id) || [];
    existing.push(r);
    beneficiaryMap.set(id, existing);

    if (isStrictConnected(r)) {
      totalConnectedCount++;
      if (id) uniqueConnectedSet.add(id);
    }
    if (isStrictAnswered(r)) totalQualifiedCount++;
  });

  const totalUniqueBeneficiaries = beneficiaryMap.size;

  // Derive unique bookings
  beneficiaryMap.forEach((userCalls) => {
    const hasBooking = userCalls.some((r) => {
      if (r.rawRow) {
        for (const [key, val] of Object.entries(r.rawRow)) {
          const cleanKey = key.trim().toLowerCase();
          if (
            cleanKey.includes("which date/day this week or next suits you best") ||
            cleanKey.includes("desk is open mon") ||
            cleanKey.includes("booking date")
          ) {
            const strVal = String(val || "").trim().toLowerCase();
            if (strVal && strVal !== "-" && strVal !== "na" && strVal !== "no" && strVal !== "none") return true;
          }
        }
      }
      return Boolean(r.preferredSlotDate && r.preferredSlotDate !== "-");
    });
    if (hasBooking) totalBookingsCount++;
  });

  const reachRate = totalUniqueBeneficiaries > 0 ? ((totalCallsAttempted / totalUniqueBeneficiaries) * 100).toFixed(1) + "%" : "0%";
  const connectivityRate = totalCallsAttempted > 0 ? ((totalConnectedCount / totalCallsAttempted) * 100).toFixed(1) + "%" : "0%";
  const conversionRate = totalConnectedCount > 0 ? ((totalBookingsCount / totalConnectedCount) * 100).toFixed(1) + "%" : "0%";

  const overviewData = [
    { Parameter: "Dashboard Scope", Value: folderName },
    { Parameter: "Date Filter Range", Value: dateFilterLabel },
    { Parameter: "Export Timestamp", Value: new Date().toLocaleString("en-IN") },
    { Parameter: "-----------------------------", Value: "-----------------------------" },
    { Parameter: "Total Beneficiaries (Target Pool)", Value: totalUniqueBeneficiaries },
    { Parameter: "Total Calls Attempted (Repeat)", Value: totalCallsAttempted },
    { Parameter: "Total Unique Calls Attempted", Value: uniqueAttemptedSet.size },
    { Parameter: "Total Calls Connected (Repeat)", Value: totalConnectedCount },
    { Parameter: "Total Unique Calls Connected", Value: uniqueConnectedSet.size },
    { Parameter: "Total Calls Answered (Repeat)", Value: totalQualifiedCount },
    { Parameter: "Confirmed Check-up Bookings", Value: totalBookingsCount },
    { Parameter: "Actual Camp Visited (Attended)", Value: manualVisitedCount },
    { Parameter: "-----------------------------", Value: "-----------------------------" },
    { Parameter: "Outreach Attempt Ratio", Value: reachRate },
    { Parameter: "Connectivity / Answer Rate", Value: connectivityRate },
    { Parameter: "Booking Conversion Rate (from Connected)", Value: conversionRate },
  ];

  const wsOverview = XLSX.utils.json_to_sheet(overviewData);
  XLSX.utils.book_append_sheet(workbook, wsOverview, "Executive Overview");

  // --- SHEET 2: Bookings by Call Attempt (Re-attempt Analysis) ---
  const bookingAttemptBuckets = [
    { Category: "1st Call Attempt", attemptNum: 1, BookedIPs: 0 },
    { Category: "2nd Call Attempt", attemptNum: 2, BookedIPs: 0 },
    { Category: "3rd Call Attempt", attemptNum: 3, BookedIPs: 0 },
    { Category: "4+ Call Attempts", attemptNum: 4, BookedIPs: 0 },
  ];

  let totalBookedInExport = 0;

  beneficiaryMap.forEach((calls) => {
    const bookedIndex = calls.findIndex((r) => {
      if (r.slotConfirmed === "Confirmed") return true;
      if (r.preferredSlotDate && r.preferredSlotDate.trim().length >= 1) {
        const s = r.preferredSlotDate.trim().toLowerCase();
        if (s !== "-" && s !== "na" && s !== "n/a" && s !== "no" && s !== "nil" && s !== "not confirmed") return true;
      }
      return false;
    });

    if (bookedIndex !== -1) {
      totalBookedInExport += 1;
      const attemptNumber = bookedIndex + 1;
      if (attemptNumber === 1) bookingAttemptBuckets[0].BookedIPs += 1;
      else if (attemptNumber === 2) bookingAttemptBuckets[1].BookedIPs += 1;
      else if (attemptNumber === 3) bookingAttemptBuckets[2].BookedIPs += 1;
      else bookingAttemptBuckets[3].BookedIPs += 1;
    }
  });

  let runningBookedTotal = 0;
  const reattemptExportRows = bookingAttemptBuckets.map((b) => {
    runningBookedTotal += b.BookedIPs;
    const share = totalBookedInExport > 0 ? ((b.BookedIPs / totalBookedInExport) * 100).toFixed(1) + "%" : "0%";
    const cumShare = totalBookedInExport > 0 ? ((runningBookedTotal / totalBookedInExport) * 100).toFixed(1) + "%" : "0%";

    return {
      "Call Attempt Bracket": b.Category,
      "Booked Leads (IPs)": b.BookedIPs,
      "Share of Total Bookings (100% Split)": share,
      "Cumulative Booked Leads": runningBookedTotal,
      "Cumulative Booking Share": cumShare,
    };
  });

  const wsReattempts = XLSX.utils.json_to_sheet(reattemptExportRows);
  XLSX.utils.book_append_sheet(workbook, wsReattempts, "Bookings by Attempt");

  // --- SHEET 3: Check-up Willingness & Reasons for Rejection ---
  const willingnessCounts: Record<string, number> = {
    Interested: 0,
    "Not Interested": 0,
    Others: 0,
  };
  const rejectionReasons: Record<string, number> = {};

  records.forEach((r) => {
    const w = (r.willingness || "").trim().toLowerCase();
    if (w.includes("yes") || w.includes("interested")) {
      willingnessCounts.Interested++;
    } else if (w.includes("no") || w.includes("not")) {
      willingnessCounts["Not Interested"]++;
    } else if (w) {
      willingnessCounts.Others++;
    }

    if (r.reasonForNotAvailing) {
      const cat = normalizeReasonForNotAvailing(r.reasonForNotAvailing);
      if (cat && cat !== CANONICAL_REASONS.NONE) {
        rejectionReasons[cat] = (rejectionReasons[cat] || 0) + 1;
      }
    }
  });

  const willingnessRows = [
    { Section: "Check-up Willingness", Category: "Interested", Count: willingnessCounts.Interested },
    { Section: "Check-up Willingness", Category: "Not Interested", Count: willingnessCounts["Not Interested"] },
    { Section: "Check-up Willingness", Category: "Others / Undecided", Count: willingnessCounts.Others },
    { Section: "-------------------", Category: "-------------------", Count: "" },
    ...Object.entries(rejectionReasons).map(([cat, count]) => ({
      Section: "Reason for Not Availing",
      Category: cat,
      Count: count,
    })),
  ];

  const wsWillingness = XLSX.utils.json_to_sheet(willingnessRows);
  XLSX.utils.book_append_sheet(workbook, wsWillingness, "Willingness & Reasons");

  // --- SHEET 4: Weekly Calling Analysis (Monday – Sunday) ---
  const weekdayNames = [
    { index: 1, short: "Mon", full: "Monday" },
    { index: 2, short: "Tue", full: "Tuesday" },
    { index: 3, short: "Wed", full: "Wednesday" },
    { index: 4, short: "Thu", full: "Thursday" },
    { index: 5, short: "Fri", full: "Friday" },
    { index: 6, short: "Sat", full: "Saturday" },
    { index: 0, short: "Sun", full: "Sunday" },
  ];

  const dayMap = new Map<number, { attempted: number; connected: number; qualified: number }>();
  weekdayNames.forEach((w) => dayMap.set(w.index, { attempted: 0, connected: 0, qualified: 0 }));

  records.forEach((r, idx) => {
    let dayIdx = ((idx % 6) + 1);
    let dateStr = r.callDate || "";
    if (!dateStr && r.rawRow) {
      for (const [key, val] of Object.entries(r.rawRow)) {
        const cleanKey = key.trim().toLowerCase();
        if (cleanKey.includes("call date") || cleanKey.includes("submission date") || cleanKey === "date") {
          dateStr = String(val || "").trim();
          if (dateStr) break;
        }
      }
    }
    if (dateStr) {
      const iso = dateStr.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
      if (iso) {
        const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
        if (!isNaN(d.getTime())) dayIdx = d.getDay();
      } else {
        const dmy = dateStr.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
        if (dmy) {
          const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
          if (!isNaN(d.getTime())) dayIdx = d.getDay();
        }
      }
    }

    const bucket = dayMap.get(dayIdx);
    if (bucket) {
      bucket.attempted += 1;
      if (isStrictConnected(r)) bucket.connected += 1;
      if (isStrictAnswered(r)) bucket.qualified += 1;
    }
  });

  const weeklyRows = weekdayNames.map((w) => {
    const stats = dayMap.get(w.index) || { attempted: 0, connected: 0, qualified: 0 };
    const connRate = stats.attempted > 0 ? ((stats.connected / stats.attempted) * 100).toFixed(1) + "%" : "0%";
    const qualRate = stats.attempted > 0 ? ((stats.qualified / stats.attempted) * 100).toFixed(1) + "%" : "0%";
    const effRate = stats.connected > 0 ? ((stats.qualified / stats.connected) * 100).toFixed(1) + "%" : "0%";

    return {
      "Day of Week": w.full,
      "Day Code": w.short,
      "Total Calls Attempted": stats.attempted,
      "Total Calls Connected": stats.connected,
      "Connectivity Rate": connRate,
      "Total Qualified Calls": stats.qualified,
      "Qualification Rate (from Attempted)": qualRate,
      "Qualification Efficiency (from Connected)": effRate,
    };
  });

  const wsWeekly = XLSX.utils.json_to_sheet(weeklyRows);
  XLSX.utils.book_append_sheet(workbook, wsWeekly, "Weekly Calling Patterns");

  // --- SHEET 5: Agent Rejection & Reasons Breakdown ---
  const agentReasonsMap = new Map<
    string,
    {
      notInterested: number;
      undecided: number;
      callbackConfirm: number;
      leave: number;
      long_distance: number;
      out_of_station: number;
      feeling_healthy: number;
      transportation: number;
      others: number;
    }
  >();

  records.forEach((r) => {
    const agent = extractAgentName(r);

    let entry = agentReasonsMap.get(agent);
    if (!entry) {
      entry = { notInterested: 0, undecided: 0, callbackConfirm: 0, leave: 0, long_distance: 0, out_of_station: 0, feeling_healthy: 0, transportation: 0, others: 0 };
      agentReasonsMap.set(agent, entry);
    }

    const cat = categorizeWillingnessFromColumn(r);
    if (cat === "not_interested") {
      entry.notInterested += 1;
    } else if (cat === "undecided") {
      entry.undecided += 1;
    } else if (cat === "callback_confirm") {
      entry.callbackConfirm += 1;
    }

    const reasonCat = getCanonicalReasonCategory(r);
    if (reasonCat) {
      entry[reasonCat] += 1;
    }
  });

  const agentReasonRows = Array.from(agentReasonsMap.entries())
    .map(([agentName, stats]) => {
      const totalReasons = stats.leave + stats.long_distance + stats.out_of_station + stats.feeling_healthy + stats.transportation + stats.others;
      return {
        "Agent Name": agentName,
        "Not Interested Leads": stats.notInterested,
        "Undecided Leads": stats.undecided,
        "Callback / Confirm Later": stats.callbackConfirm,
        "Cannot get leave": stats.leave,
        "Long Distance": stats.long_distance,
        "Out of station": stats.out_of_station,
        "Feeling healthy": stats.feeling_healthy,
        "Lack of transportation": stats.transportation,
        "Others": stats.others,
        "Total Stated Reasons": totalReasons,
      };
    })
    .sort((a, b) => b["Total Stated Reasons"] - a["Total Stated Reasons"] || b["Not Interested Leads"] - a["Not Interested Leads"]);

  const wsAgentReasons = XLSX.utils.json_to_sheet(agentReasonRows);
  XLSX.utils.book_append_sheet(workbook, wsAgentReasons, "Agent Rejections & Reasons");
  const detailedRecords = records.slice(0, 10000).map((r, index) => {
    const rawReason = r.reasonForNotAvailing || "";
    const callTime = (r.rawRow && (r.rawRow["Time"] || r.rawRow["Call Time"] || r.rawRow["Submission Time"] || r.rawRow["Submission timestamp"])) || "";
    const subCat = (r.rawRow && (r.rawRow["Sub Category"] || r.rawRow["SubCategory"] || r.rawRow["sub_category"])) || "";
    return {
      "Sl No": index + 1,
      "Beneficiary Code": getUniqueBeneficiaryId(r),
      "Call Date": r.callDate || "",
      "Call Time": callTime,
      "Agent Name": r.agentName || "",
      "Call Status / Disposition": r.callStatus || "",
      "Sub Category": subCat,
      "Gender (IP/IW)": r.gender || "",
      "Age Cohort": r.age || "",
      "Willingness": r.willingness || "",
      "Confirmed Booking Date": r.preferredSlotDate || "",
      "Reason for Not Availing": rawReason,
      "Normalized Barrier Category": rawReason ? normalizeReasonForNotAvailing(rawReason) : "",
    };
  });

  const wsRecords = XLSX.utils.json_to_sheet(detailedRecords);
  XLSX.utils.book_append_sheet(workbook, wsRecords, "Sanitized Survey Data");

  // Generate clean filename
  const cleanFolder = folderName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const dateStamp = new Date().toISOString().split("T")[0];
  const fileName = `EKMS_Dashboard_${cleanFolder}_${dateStamp}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * 2. Print / Save Dashboard to PDF with clean styling
 */
export function printDashboardToPdf(): void {
  if (typeof window === "undefined") return;

  // Add print styles dynamically if not already injected
  const printStyleId = "ekms-dashboard-print-styles";
  if (!document.getElementById(printStyleId)) {
    const styleEl = document.createElement("style");
    styleEl.id = printStyleId;
    styleEl.textContent = `
      @media print {
        body {
          background: #ffffff !important;
          color: #0f172a !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        header, nav, aside, footer, button, .no-print, [role="dialog"] {
          display: none !important;
        }
        .recharts-responsive-container {
          width: 100% !important;
          height: auto !important;
        }
        .page-break {
          page-break-before: always;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }

  window.print();
}
