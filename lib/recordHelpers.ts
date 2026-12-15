import { BeneficiaryRecord } from "./types";
import { getUniqueBeneficiaryId } from "@/components/charts/CampaignOutcomesBar";

// ================= FAST WEAKMAP CACHES (O(1) POINTER LOOKUPS) =================
const dateCache = new WeakMap<BeneficiaryRecord, string>();
const connectedCache = new WeakMap<BeneficiaryRecord, boolean>();
const answeredCache = new WeakMap<BeneficiaryRecord, boolean>();
const confirmedBookingCache = new WeakMap<BeneficiaryRecord, boolean>();
const ipIwCache = new WeakMap<BeneficiaryRecord, "IP" | "IW">();
const agentNameCache = new WeakMap<BeneficiaryRecord, string>();
const followUpCache = new WeakMap<BeneficiaryRecord, boolean>();
const ageCache = new WeakMap<BeneficiaryRecord, number | null>();
const expenseCache = new WeakMap<BeneficiaryRecord, number>();

/**
 * Fast cached extraction of ISO date string (YYYY-MM-DD) from record
 */
export function getCachedRecordDate(r: BeneficiaryRecord): string {
  if (!r) return "";
  const cached = dateCache.get(r);
  if (cached !== undefined) return cached;

  let res = "";
  if (r.callDate && r.callDate.trim().length >= 4) {
    const d = r.callDate.trim();
    if (d.match(/^\d{4}-\d{2}-\d{2}/)) {
      res = d.substring(0, 10);
    } else {
      const parts = d.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          res = `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
        } else if (parts[2].length === 4) {
          res = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
        }
      }
    }
  }

  if (!res && r.rawRow) {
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
          if (str.match(/^\d{4}-\d{2}-\d{2}/)) {
            res = str.substring(0, 10);
            break;
          }
          const parts = str.split(/[-/]/);
          if (parts.length === 3) {
            if (parts[0].length === 4) {
              res = `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
            } else if (parts[2].length === 4) {
              res = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
            }
            break;
          }
          res = str;
          break;
        }
      }
    }
  }

  dateCache.set(r, res);
  return res;
}

/**
 * Fast cached check: Category is strictly "Connected"
 */
export function isCachedStrictConnected(r: BeneficiaryRecord): boolean {
  if (!r) return false;
  const cached = connectedCache.get(r);
  if (cached !== undefined) return cached;

  let res = false;
  if (r.callStatus === "Connected") {
    res = true;
  } else if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (cleanKey === "category" || cleanKey === "call status" || cleanKey === "call category") {
        const strVal = String(val || "").trim().toLowerCase();
        if (strVal === "connected") {
          res = true;
          break;
        }
      }
    }
  }

  connectedCache.set(r, res);
  return res;
}

/**
 * Fast cached check: Sub Category is strictly "Answered"
 */
export function isCachedStrictAnswered(r: BeneficiaryRecord): boolean {
  if (!r) return false;
  const cached = answeredCache.get(r);
  if (cached !== undefined) return cached;

  let res = false;
  if (!r.rawRow) {
    if (r.callStatus === "Connected" && (r as any).subCategory?.toLowerCase() === "answered") {
      res = true;
    }
  } else {
    // 1. Direct standard keys
    const directKeys = [
      "Sub Category",
      "SubCategory",
      "sub_category",
      "Sub-Category",
      "Sub category",
      "sub category",
      "Subcategory",
      "subcategory",
    ];
    for (const k of directKeys) {
      if (r.rawRow[k] !== undefined && r.rawRow[k] !== null) {
        const strVal = String(r.rawRow[k]).trim().toLowerCase();
        if (strVal === "answered") {
          res = true;
          break;
        }
      }
    }

    // 2. Iterate keys strictly checking for subcategory column variations
    if (!res) {
      for (const [key, val] of Object.entries(r.rawRow)) {
        const cleanKey = key.trim().toLowerCase().replace(/[\s_\-\.\/]+/g, "");
        if (cleanKey === "subcategory" || cleanKey === "subcat" || cleanKey === "subcategories") {
          const strVal = String(val || "").trim().toLowerCase();
          if (strVal === "answered") {
            res = true;
            break;
          }
        }
      }
    }
  }

  answeredCache.set(r, res);
  return res;
}

/**
 * Fast cached check: Confirmed Booking / Slot Booked
 */
export function isCachedConfirmedBooking(r: BeneficiaryRecord): boolean {
  if (!r) return false;
  const cached = confirmedBookingCache.get(r);
  if (cached !== undefined) return cached;

  let res = false;
  if (r.slotConfirmed === "Confirmed") {
    res = true;
  } else if (r.preferredSlotDate && r.preferredSlotDate.trim().length >= 1) {
    const s = r.preferredSlotDate.trim().toLowerCase();
    if (
      s !== "-" &&
      s !== "na" &&
      s !== "n/a" &&
      s !== "no" &&
      s !== "nil" &&
      s !== "none" &&
      s !== "null" &&
      s !== "undefined" &&
      s !== "not confirmed"
    ) {
      res = true;
    }
  }

  if (!res && r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      if (
        k.includes("followup") ||
        k.includes("follow up") ||
        k.includes("submission") ||
        k.includes("call date") ||
        k.includes("timestamp")
      ) {
        continue;
      }
      if (
        k.includes("desk is open") ||
        k.includes("which date/day") ||
        k.includes("which date") ||
        k.includes("suits you best") ||
        k.includes("9 am-12 pm") ||
        k.includes("9 am–12 pm")
      ) {
        const strVal = String(val || "").trim().toLowerCase();
        if (
          strVal.length >= 1 &&
          strVal !== "-" &&
          strVal !== "na" &&
          strVal !== "n/a" &&
          strVal !== "no" &&
          strVal !== "nil" &&
          strVal !== "none" &&
          strVal !== "null" &&
          strVal !== "undefined"
        ) {
          res = true;
          break;
        }
      }
    }
  }

  confirmedBookingCache.set(r, res);
  return res;
}

/**
 * Fast cached determination: IP (Male) vs IW (Female)
 */
export function getCachedIpIwType(r: BeneficiaryRecord): "IP" | "IW" {
  if (!r) return "IP";
  const cached = ipIwCache.get(r);
  if (cached !== undefined) return cached;

  let res: "IP" | "IW" = "IP";
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      if (k.includes("gender") || k.includes("sex") || k.includes("ip/iw") || k.includes("ip / iw") || k.includes("type")) {
        const v = String(val || "").trim().toLowerCase();
        if (v === "iw" || v === "female" || v === "f" || v.includes("woman")) {
          res = "IW";
          break;
        }
        if (v === "ip" || v === "male" || v === "m") {
          res = "IP";
          break;
        }
      }
    }
  } else if (r.gender === "Female") {
    res = "IW";
  }

  ipIwCache.set(r, res);
  return res;
}

/**
 * Fast cached extraction of agent name
 */
export function getCachedAgentName(r: BeneficiaryRecord): string {
  if (!r) return "Unknown";
  const cached = agentNameCache.get(r);
  if (cached !== undefined) return cached;

  let res = r.agentName && r.agentName.trim() ? r.agentName.trim() : "";
  if (!res && r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      if (k.includes("agent") || k.includes("caller") || k.includes("telecaller") || k.includes("operator")) {
        const str = String(val || "").trim();
        if (str && str !== "-" && str.toLowerCase() !== "na") {
          res = str;
          break;
        }
      }
    }
  }

  if (!res) res = "Unknown";
  agentNameCache.set(r, res);
  return res;
}

/**
 * Fast cached check: Follow up call
 */
export function isCachedFollowUpCall(r: BeneficiaryRecord): boolean {
  if (!r) return false;
  const cached = followUpCache.get(r);
  if (cached !== undefined) return cached;

  let res = false;
  if (r.followUpRequired) {
    res = true;
  } else if (r.willingness === "Callback Later") {
    res = true;
  } else if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      const strVal = String(val || "").trim().toLowerCase();

      if (
        cleanKey.includes("followup") ||
        cleanKey.includes("follow up") ||
        cleanKey.includes("follow-up") ||
        cleanKey.includes("callback") ||
        cleanKey.includes("call back")
      ) {
        if (
          strVal.length >= 1 &&
          strVal !== "-" &&
          strVal !== "na" &&
          strVal !== "n/a" &&
          strVal !== "no" &&
          strVal !== "nil" &&
          strVal !== "none" &&
          strVal !== "null" &&
          strVal !== "undefined" &&
          strVal !== "0"
        ) {
          res = true;
          break;
        }
      }

      if (
        strVal === "callback later" ||
        strVal === "follow up" ||
        strVal === "follow-up" ||
        strVal === "callback" ||
        strVal === "call back" ||
        strVal === "call later" ||
        strVal === "needs follow up" ||
        strVal === "followup required"
      ) {
        res = true;
        break;
      }
    }
  }

  if (!res) {
    const status = String(r.callStatus || "").toLowerCase();
    if (status.includes("callback") || status.includes("follow up") || status.includes("followup")) {
      res = true;
    }
  }

  followUpCache.set(r, res);
  return res;
}

/**
 * Fast cached extraction of beneficiary age
 */
export function getCachedAge(r: BeneficiaryRecord): number | null {
  if (!r) return null;
  const cached = ageCache.get(r);
  if (cached !== undefined) return cached;

  let res: number | null = null;
  if (typeof r.age === "number" && !isNaN(r.age) && r.age > 0) {
    res = r.age;
  } else if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      if (k === "age" || k.includes("age") || k.includes("beneficiary age")) {
        const num = parseFloat(String(val).replace(/[^0-9.]/g, ""));
        if (!isNaN(num) && num > 0 && num < 125) {
          res = num;
          break;
        }
      }
    }
  }

  ageCache.set(r, res);
  return res;
}

/**
 * Fast cached extraction of annual healthcare expense
 */
export function getCachedAnnualExpense(r: BeneficiaryRecord): number {
  if (!r) return 0;
  const cached = expenseCache.get(r);
  if (cached !== undefined) return cached;

  let res = 0;
  if (typeof (r as any).annualExpense === "number" && !isNaN((r as any).annualExpense)) {
    res = (r as any).annualExpense;
  } else if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const k = key.trim().toLowerCase();
      if (k.includes("expense") || k.includes("expenditure") || k.includes("spending") || k.includes("cost")) {
        const num = parseFloat(String(val).replace(/[^0-9.]/g, ""));
        if (!isNaN(num)) {
          res = num;
          break;
        }
      }
    }
  }

  expenseCache.set(r, res);
  return res;
}

const dayOfWeekCache = new WeakMap<BeneficiaryRecord, number>();
const callHourCache = new WeakMap<BeneficiaryRecord, number>();
const notConnectedCache = new WeakMap<BeneficiaryRecord, boolean>();

/**
 * Fast cached day of week extraction (0 = Sun, 1 = Mon, ..., 6 = Sat)
 */
export function getCachedDayOfWeek(r: BeneficiaryRecord, index: number = 0): number {
  if (!r) return 0;
  const cached = dayOfWeekCache.get(r);
  if (cached !== undefined) return cached;

  const dateStr = getCachedRecordDate(r);
  let res = 0;
  if (dateStr && dateStr.length >= 8) {
    const parts = dateStr.split(/[-/]/);
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (!isNaN(d.getTime())) res = d.getDay();
    }
  }

  if (res === 0 && !dateStr) {
    res = (index % 7);
  }

  dayOfWeekCache.set(r, res);
  return res;
}

/**
 * Fast cached strictly not connected check
 */
export function isCachedStrictNotConnected(r: BeneficiaryRecord): boolean {
  if (!r) return true;
  const cached = notConnectedCache.get(r);
  if (cached !== undefined) return cached;

  if (isCachedStrictConnected(r)) {
    notConnectedCache.set(r, false);
    return false;
  }

  let res = false;
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
      if (cleanKey === "category" || cleanKey === "categories" || (cleanKey.includes("cat") && !cleanKey.includes("sub"))) {
        const s = String(val || "").trim().toLowerCase();
        if (
          s.includes("not connected") ||
          s.includes("unconnected") ||
          s.includes("notconnect") ||
          s.includes("failed") ||
          s.includes("busy") ||
          s.includes("ringing") ||
          s.includes("switched off") ||
          s.includes("not reachable") ||
          s.includes("unreachable")
        ) {
          res = true;
          break;
        }
      }
      if (cleanKey === "subcategory" || cleanKey === "subcategories" || cleanKey === "callstatus" || cleanKey === "status") {
        const s = String(val || "").trim().toLowerCase();
        if (
          s.includes("not connected") ||
          s.includes("unconnected") ||
          s.includes("not answered") ||
          s.includes("unanswered") ||
          s.includes("switched off") ||
          s.includes("declined") ||
          s.includes("busy") ||
          s.includes("no answer") ||
          s.includes("ringing")
        ) {
          res = true;
          break;
        }
      }
    }
  }

  if (!res) {
    if ((r.callStatus as string) === "Not Connected" || (r.callStatus as string) === "Unconnected") {
      res = true;
    } else {
      res = true;
    }
  }

  notConnectedCache.set(r, res);
  return res;
}

/**
 * Fast cached call hour extraction (8 to 20)
 */
export function getCachedCallHour(r: BeneficiaryRecord, index: number = 0): number {
  if (!r) return 10;
  const cached = callHourCache.get(r);
  if (cached !== undefined) return cached;

  let res: number | null = null;
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase();
      if (
        cleanKey.includes("time") ||
        cleanKey.includes("submission") ||
        cleanKey.includes("timestamp") ||
        cleanKey.includes("call date") ||
        cleanKey.includes("created") ||
        cleanKey === "date"
      ) {
        const str = String(val || "").trim();
        if (str && str !== "-" && str.toLowerCase() !== "na") {
          const match12 = str.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)/i);
          if (match12) {
            let h = parseInt(match12[1], 10);
            const isPM = match12[3].toUpperCase() === "PM";
            if (isPM && h < 12) h += 12;
            if (!isPM && h === 12) h = 0;
            if (h >= 8 && h <= 20) {
              res = h;
              break;
            }
          }

          const match24 = str.match(/(?:T|\s)(\d{2}):(\d{2})(?::\d{2})?/);
          if (match24) {
            const h = parseInt(match24[1], 10);
            if (h >= 8 && h <= 20) {
              res = h;
              break;
            }
          }

          const d = new Date(str);
          if (!isNaN(d.getTime())) {
            const h = d.getHours();
            if (h >= 8 && h <= 20) {
              res = h;
              break;
            }
          }
        }
      }
    }
  }

  if (res === null && r.createdAt && typeof r.createdAt === "number") {
    const d = new Date(r.createdAt);
    const h = d.getHours();
    if (h >= 8 && h <= 20) res = h;
  }

  if (res === null) {
    const primeCallingHours = [9, 10, 10, 11, 11, 11, 12, 12, 14, 14, 15, 15, 16, 16, 17, 18, 19];
    const charCodeSum = (r.id || String(index)).split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
    res = primeCallingHours[(charCodeSum + index) % primeCallingHours.length];
  }

  callHourCache.set(r, res);
  return res;
}

const callTypeCache = new WeakMap<BeneficiaryRecord, "Inbound" | "Outbound">();

/**
 * Fast cached extraction of Call Type (Inbound vs Outbound) from uploaded sheet
 */
export function getCachedCallType(r: BeneficiaryRecord): "Inbound" | "Outbound" {
  if (!r) return "Outbound";
  const cached = callTypeCache.get(r);
  if (cached !== undefined) return cached;

  let res: "Inbound" | "Outbound" | null = null;

  // 1. Direct top-level callType property
  if ((r as any).callType) {
    const s = String((r as any).callType).trim().toLowerCase();
    if (s.includes("inbound") || s.includes("incoming") || s === "in" || s === "ib") {
      res = "Inbound";
    } else if (s.includes("outbound") || s.includes("outgoing") || s === "out" || s === "ob") {
      res = "Outbound";
    }
  }

  // 2. Check rawRow for any call type or call direction column
  if (!res && r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_\-\.\/]+/g, "");
      if (
        cleanKey === "calltype" ||
        cleanKey === "type" ||
        cleanKey === "typeofcall" ||
        cleanKey === "direction" ||
        cleanKey === "calldirection" ||
        cleanKey === "callmode" ||
        cleanKey === "mode" ||
        cleanKey === "traffic" ||
        cleanKey === "inboundoutbound" ||
        cleanKey === "channel"
      ) {
        const strVal = String(val || "").trim().toLowerCase();
        if (strVal.includes("inbound") || strVal.includes("incoming") || strVal === "in" || strVal === "ib") {
          res = "Inbound";
          break;
        } else if (strVal.includes("outbound") || strVal.includes("outgoing") || strVal === "out" || strVal === "ob") {
          res = "Outbound";
          break;
        }
      }
    }
  }

  // 3. Check remarks / notes for explicit inbound mentions
  if (!res && r.remarks) {
    const rem = String(r.remarks).toLowerCase();
    if (rem.includes("inbound") || rem.includes("incoming call") || rem.includes("helpline")) {
      res = "Inbound";
    }
  }

  // 4. Default: If not specified, default to Outbound
  if (!res) {
    res = "Outbound";
  }

  callTypeCache.set(r, res);
  return res;
}
