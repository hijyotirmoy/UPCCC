import { BeneficiaryRecord, FolderSummaryData, SurveyFolder } from "./types";
import { normalizeReasonForNotAvailing } from "./dataNormalizer";
import {
  isStrictConnected,
  isStrictAnswered,
  isInsuredWoman,
  getGenderCategory,
} from "@/components/charts/CallFunnelKPI";
import { isFollowUpCall } from "@/components/charts/AgentPerformance";

// Helper to extract ISO format date string (YYYY-MM-DD) from record
export function extractRecordDate(r: BeneficiaryRecord): string {
  if (r.callDate && r.callDate.trim().length >= 4) {
    const d = r.callDate.trim();
    if (d.match(/^\d{4}-\d{2}-\d{2}/)) return d.substring(0, 10);
    const parts = d.split(/[-/]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
      if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
  }

  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("call date") ||
        cleanKey.includes("submission date") ||
        cleanKey.includes("date of call") ||
        cleanKey === "date"
      ) {
        const str = String(val || "").trim();
        if (str && str !== "-" && str.toLowerCase() !== "na") {
          if (str.match(/^\d{4}-\d{2}-\d{2}/)) return str.substring(0, 10);
          const parts = str.split(/[-/]/);
          if (parts.length === 3) {
            if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
            if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
          }
          return str;
        }
      }
    }
  }

  return "";
}

// Helper to check confirmed slot
function isConfirmedBooking(r: BeneficiaryRecord): boolean {
  if (r.isManualEntry || r.id.startsWith("rec_man_")) return true;
  if (r.slotConfirmed === "Confirmed") return true;
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (cleanKey.includes("slot") || cleanKey.includes("confirmed") || cleanKey.includes("booking")) {
        const v = String(val || "").trim().toLowerCase();
        if (v === "confirmed" || v === "yes" || v === "booked") return true;
      }
    }
  }
  return false;
}

// Helper for willingness
function isWilling(r: BeneficiaryRecord): boolean {
  if (r.willingness === "Yes") return true;
  if (r.slotConfirmed === "Confirmed") return true;
  if (r.rawRow) {
    const rawWilling = String(
      r.rawRow["Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?"] || ""
    ).toLowerCase();
    if (rawWilling === "yes" || rawWilling === "y" || rawWilling.includes("willing") || rawWilling.includes("agreed")) {
      return true;
    }
  }
  return false;
}

// Helper for not interested
function isNotInterested(r: BeneficiaryRecord): boolean {
  if (r.rawRow && typeof r.rawRow === "object") {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");

      if (
        cleanKey.includes("visit") ||
        cleanKey.includes("dispensary") ||
        cleanKey.includes("hospital") ||
        cleanKey.includes("past") ||
        cleanKey.includes("earlier") ||
        cleanKey.includes("previous") ||
        cleanKey.includes("sub") ||
        cleanKey.includes("agent")
      ) {
        continue;
      }

      if (
        cleanKey.includes("reason for not taking advantage") ||
        cleanKey.includes("if not interested, may i know the reason") ||
        cleanKey.includes("may i know the reason for not taking advantage") ||
        cleanKey.includes("reason for not availing") ||
        cleanKey.includes("not interested in availing") ||
        cleanKey.includes("why not interested") ||
        (cleanKey.includes("reason") &&
          (cleanKey.includes("check-up") ||
            cleanKey.includes("checkup") ||
            cleanKey.includes("advantage") ||
            cleanKey.includes("free") ||
            cleanKey.includes("not interested")))
      ) {
        const str = String(val !== undefined && val !== null ? val : "").trim();
        if (
          str &&
          str !== "-" &&
          str !== "0" &&
          str.toLowerCase() !== "na" &&
          str.toLowerCase() !== "null"
        ) {
          return true;
        }
      }
    }
  }
  return r.willingness === "No";
}

// Helper for raw reason text
function getReasonText(r: BeneficiaryRecord): string {
  if (r.rawRow && typeof r.rawRow === "object") {
    let matchedColumn = false;
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/['"“”]/g, "");

      if (
        cleanKey.includes("visit") ||
        cleanKey.includes("dispensary") ||
        cleanKey.includes("hospital") ||
        cleanKey.includes("past") ||
        cleanKey.includes("earlier") ||
        cleanKey.includes("previous") ||
        cleanKey.includes("sub") ||
        cleanKey.includes("agent")
      ) {
        continue;
      }

      if (
        cleanKey.includes("reason for not taking advantage") ||
        cleanKey.includes("if not interested, may i know the reason") ||
        cleanKey.includes("may i know the reason for not taking advantage") ||
        cleanKey.includes("reason for not availing") ||
        cleanKey.includes("not interested in availing") ||
        cleanKey.includes("why not interested") ||
        (cleanKey.includes("reason") &&
          (cleanKey.includes("check-up") ||
            cleanKey.includes("checkup") ||
            cleanKey.includes("advantage") ||
            cleanKey.includes("free") ||
            cleanKey.includes("not interested")))
      ) {
        matchedColumn = true;
        const str = String(val !== undefined && val !== null ? val : "").trim();
        if (
          str &&
          str !== "-" &&
          str.toLowerCase() !== "na" &&
          str.toLowerCase() !== "n/a"
        ) {
          return str;
        }
      }
    }
    if (matchedColumn) return "";
  }

  if (
    r.reasonForNotAvailing &&
    r.reasonForNotAvailing !== "-" &&
    r.reasonForNotAvailing.toLowerCase() !== "na" &&
    r.reasonForNotAvailing.toLowerCase() !== "n/a"
  ) {
    return r.reasonForNotAvailing;
  }
  return "";
}

// Helper for healthcare expense number
function getHealthcareExpense(r: BeneficiaryRecord): number | null {
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("expense") ||
        cleanKey.includes("healthcare expense") ||
        cleanKey.includes("annual average healthcare") ||
        cleanKey.includes("medical expense") ||
        cleanKey.includes("average expense") ||
        (cleanKey.includes("annual") && cleanKey.includes("expense"))
      ) {
        if (val !== undefined && val !== null && val !== "" && val !== "-") {
          const numStr = String(val).replace(/[^0-9.]/g, "");
          const num = parseFloat(numStr);
          if (!isNaN(num)) return num;
        }
      }
    }
  }
  return null;
}

// Helper for age
function getRecordAge(r: BeneficiaryRecord): number | null {
  if (r.age && r.age > 0) return r.age;
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (cleanKey === "age" || cleanKey.includes("age of beneficiary") || cleanKey.includes("patient age")) {
        const num = parseInt(String(val || "").replace(/[^0-9]/g, ""), 10);
        if (!isNaN(num) && num > 0 && num < 120) return num;
      }
    }
  }
  return null;
}

// Helper for past diagnosis
function getPastDiagnosis(r: BeneficiaryRecord): { status: "Yes" | "No" | "NA"; conditions: string[] } {
  let status: "Yes" | "No" | "NA" = "NA";
  let conditions: string[] = [];

  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (cleanKey.includes("diagnosed with any health condition in past") || cleanKey.includes("diagnosed in past") || cleanKey.includes("past health condition")) {
        const str = String(val || "").trim().toLowerCase();
        if (str === "yes" || str === "y" || str.includes("yes")) status = "Yes";
        else if (str === "no" || str === "n" || str.includes("no")) status = "No";
      }

      if (cleanKey.includes("what condition you were diagnosed with") || cleanKey.includes("diagnosed condition") || cleanKey.includes("disease diagnosed")) {
        const str = String(val || "").trim();
        if (str && str !== "-" && str.toLowerCase() !== "na" && str.toLowerCase() !== "null" && str.toLowerCase() !== "no") {
          conditions = str.split(/[,;/|]+/).map((s) => s.trim()).filter(Boolean);
        }
      }
    }
  }

  return { status, conditions };
}

/**
 * Computes a lightweight, pre-aggregated FolderSummaryData document from raw records
 */
export function computeFolderSummary(
  records: BeneficiaryRecord[],
  folderId: string,
  folderName: string
): FolderSummaryData {
  const activeRecords = records.filter((r) => !r.isHidden);

  let totalAttempts = activeRecords.length;
  let totalConnected = 0;
  let totalQualified = 0;
  let totalConfirmedBookings = 0;
  let totalWilling = 0;
  let totalNotInterested = 0;

  const reasonCounts: Record<string, number> = {};
  let totalReasonsCount = 0;

  let availedYes = 0;
  let availedNo = 0;
  const diseaseCounts: Record<string, number> = {
    "Blood Pressure": 0,
    "Sugar": 0,
    "Chest Pain": 0,
    "Cough": 0,
    "Joint Pain/Back Pain": 0,
    "Maternal/Pregnancy": 0,
    "Others": 0,
  };

  let maleCount = 0;
  let femaleCount = 0;
  let unspecifiedGenderCount = 0;

  const ageBracketsMap: Record<string, { total: number; ipMale: number; iwFemale: number; unspecified: number }> = {
    "< 20": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "20-29": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "30-39": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "40-49": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "50-59": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "60-69": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "70+": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
    "Unknown": { total: 0, ipMale: 0, iwFemale: 0, unspecified: 0 },
  };

  let expensePositiveSum = 0;
  let expensePositiveCount = 0;
  let expenseTotalCount = 0;

  const dailyTrendMap: Record<string, { attempted: number; connected: number; confirmed: number }> = {};
  const agentMap: Record<string, {
    callsAttempted: number;
    callsConnected: number;
    qualifiedCalls: number;
    confirmedBookings: number;
    willingCount: number;
    notInterestedCount: number;
    followUpCount: number;
  }> = {};

  for (const r of activeRecords) {
    const connected = isStrictConnected(r);
    const qualified = isStrictAnswered(r);
    const confirmed = isConfirmedBooking(r);
    const willing = isWilling(r);
    const notInt = isNotInterested(r);

    if (connected) totalConnected++;
    if (qualified) totalQualified++;
    if (confirmed) totalConfirmedBookings++;
    if (willing) totalWilling++;
    if (notInt) totalNotInterested++;

    // Reasons
    const rawReason = getReasonText(r);
    if (rawReason) {
      const canonical = normalizeReasonForNotAvailing(rawReason);
      reasonCounts[canonical] = (reasonCounts[canonical] || 0) + 1;
      totalReasonsCount++;
    }

    // Past Diagnosis
    const diagnosis = getPastDiagnosis(r);
    if (diagnosis.status === "Yes") {
      availedYes++;
      if (diagnosis.conditions.length > 0) {
        for (const cond of diagnosis.conditions) {
          const c = cond.toLowerCase();
          if (c.includes("bp") || c.includes("pressure") || c.includes("hypertension")) diseaseCounts["Blood Pressure"]++;
          else if (c.includes("sugar") || c.includes("diabetes") || c.includes("diabetic")) diseaseCounts["Sugar"]++;
          else if (c.includes("chest") || c.includes("heart") || c.includes("cardiac")) diseaseCounts["Chest Pain"]++;
          else if (c.includes("cough") || c.includes("cold") || c.includes("tb") || c.includes("respiratory")) diseaseCounts["Cough"]++;
          else if (c.includes("joint") || c.includes("back") || c.includes("knee") || c.includes("arthritis") || c.includes("pain")) diseaseCounts["Joint Pain/Back Pain"]++;
          else if (c.includes("maternal") || c.includes("pregnancy") || c.includes("pregnant") || c.includes("delivery")) diseaseCounts["Maternal/Pregnancy"]++;
          else diseaseCounts["Others"]++;
        }
      } else {
        diseaseCounts["Others"]++;
      }
    } else if (diagnosis.status === "No") {
      availedNo++;
    }

    // Gender
    const genderCat = getGenderCategory(r);
    if (genderCat === "IP (Male)") maleCount++;
    else if (genderCat === "IW (Female)") femaleCount++;
    else unspecifiedGenderCount++;

    // Age
    const age = getRecordAge(r);
    let bracket = "Unknown";
    if (age !== null) {
      if (age < 20) bracket = "< 20";
      else if (age < 30) bracket = "20-29";
      else if (age < 40) bracket = "30-39";
      else if (age < 50) bracket = "40-49";
      else if (age < 60) bracket = "50-59";
      else if (age < 70) bracket = "60-69";
      else bracket = "70+";
    }

    if (ageBracketsMap[bracket]) {
      ageBracketsMap[bracket].total++;
      if (genderCat === "IP (Male)") ageBracketsMap[bracket].ipMale++;
      else if (genderCat === "IW (Female)") ageBracketsMap[bracket].iwFemale++;
      else ageBracketsMap[bracket].unspecified++;
    }

    // Healthcare expenses
    const exp = getHealthcareExpense(r);
    if (exp !== null) {
      expenseTotalCount++;
      if (exp > 0) {
        expensePositiveSum += exp;
        expensePositiveCount++;
      }
    }

    // Daily Trend
    const dateStr = extractRecordDate(r);
    if (dateStr) {
      if (!dailyTrendMap[dateStr]) {
        dailyTrendMap[dateStr] = { attempted: 0, connected: 0, confirmed: 0 };
      }
      dailyTrendMap[dateStr].attempted++;
      if (connected) dailyTrendMap[dateStr].connected++;
      if (confirmed) dailyTrendMap[dateStr].confirmed++;
    }

    // Agent Leaderboard
    const agentName = (r.agentName && r.agentName.trim() && r.agentName.toLowerCase() !== "na")
      ? r.agentName.trim()
      : (r.rawRow?.["Agent Name"] || r.rawRow?.["agent"] || "Unassigned");

    if (!agentMap[agentName]) {
      agentMap[agentName] = {
        callsAttempted: 0,
        callsConnected: 0,
        qualifiedCalls: 0,
        confirmedBookings: 0,
        willingCount: 0,
        notInterestedCount: 0,
        followUpCount: 0,
      };
    }
    agentMap[agentName].callsAttempted++;
    if (connected) agentMap[agentName].callsConnected++;
    if (qualified) agentMap[agentName].qualifiedCalls++;
    if (confirmed) agentMap[agentName].confirmedBookings++;
    if (willing) agentMap[agentName].willingCount++;
    if (notInt) agentMap[agentName].notInterestedCount++;
    if (isFollowUpCall(r)) agentMap[agentName].followUpCount++;
  }

  // Format reasons array sorted descending
  const reasonsBreakdown = Object.entries(reasonCounts)
    .map(([reason, count]) => ({
      reason,
      count,
      percentage: totalReasonsCount > 0 ? parseFloat(((count / totalReasonsCount) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Format past diagnosis disease breakdown
  const diseases = Object.entries(diseaseCounts).map(([name, count]) => ({ name, count }));

  // Format age brackets
  const ageBrackets = Object.entries(ageBracketsMap).map(([bracket, counts]) => ({
    bracket,
    total: counts.total,
    ipMale: counts.ipMale,
    iwFemale: counts.iwFemale,
    unspecified: counts.unspecified,
  }));

  // Format daily trend sorted chronologically
  const dailyCallingTrend = Object.entries(dailyTrendMap)
    .map(([date, counts]) => ({
      date,
      attempted: counts.attempted,
      connected: counts.connected,
      confirmed: counts.confirmed,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Format agent leaderboard sorted by confirmed bookings
  const agentLeaderboard = Object.entries(agentMap)
    .map(([agentName, metrics]) => ({
      agentName,
      ...metrics,
      conversionRate: metrics.callsAttempted > 0
        ? parseFloat(((metrics.confirmedBookings / metrics.callsAttempted) * 100).toFixed(1))
        : 0,
    }))
    .sort((a, b) => b.confirmedBookings - a.confirmedBookings);

  return {
    folderId,
    folderName,
    updatedAt: Date.now(),
    totalRecords: activeRecords.length,
    totalAttempts,
    totalConnected,
    totalQualified,
    totalConfirmedBookings,
    totalWilling,
    totalNotInterested,
    reasonsBreakdown,
    interestDistribution: {
      willing: totalWilling,
      notWilling: totalNotInterested,
      noResponse: Math.max(0, totalAttempts - (totalWilling + totalNotInterested)),
    },
    pastDiagnosis: {
      availedYes,
      availedNo,
      diseases,
    },
    genderDistribution: {
      ipMale: maleCount,
      iwFemale: femaleCount,
      unspecified: unspecifiedGenderCount,
    },
    ageBrackets,
    annualExpenses: {
      average: expensePositiveCount > 0 ? Math.round(expensePositiveSum / expensePositiveCount) : 0,
      positiveEntriesCount: expensePositiveCount,
      totalEntriesCount: expenseTotalCount,
    },
    dailyCallingTrend,
    agentLeaderboard,
  };
}
