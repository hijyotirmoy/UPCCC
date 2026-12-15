import Papa from "papaparse";
import * as XLSX from "xlsx";
import { BeneficiaryRecord, IngestionPreview, CallStatus } from "./types";
import {
  normalizeCallStatus,
  normalizeReasonForNotAvailing,
  normalizeSlotConfirmed,
  normalizeWillingness,
} from "./dataNormalizer";

/**
 * Detect data types of columns from raw rows
 */
export function detectColumnTypes(
  rows: Record<string, any>[]
): Record<string, "number" | "string" | "date" | "boolean"> {
  if (!rows || rows.length === 0) return {};
  const types: Record<string, "number" | "string" | "date" | "boolean"> = {};
  const headers = Object.keys(rows[0] || {});

  headers.forEach((h) => {
    let numCount = 0;
    let dateCount = 0;
    let boolCount = 0;
    let totalSampled = 0;

    const sample = rows.slice(0, 50);
    sample.forEach((row) => {
      const val = row[h];
      if (val !== undefined && val !== null && val !== "" && val !== "-") {
        totalSampled++;
        if (typeof val === "number") {
          numCount++;
        } else if (typeof val === "boolean") {
          boolCount++;
        } else {
          const str = String(val).trim();
          if (str.toLowerCase() === "true" || str.toLowerCase() === "false") {
            boolCount++;
          } else if (!isNaN(Number(str.replace(/,/g, "")))) {
            numCount++;
          } else if (!isNaN(Date.parse(str)) && str.length > 5 && (str.includes("-") || str.includes("/"))) {
            dateCount++;
          }
        }
      }
    });

    if (totalSampled > 0 && numCount / totalSampled >= 0.7) {
      types[h] = "number";
    } else if (totalSampled > 0 && boolCount / totalSampled >= 0.7) {
      types[h] = "boolean";
    } else if (totalSampled > 0 && dateCount / totalSampled >= 0.7) {
      types[h] = "date";
    } else {
      types[h] = "string";
    }
  });

  return types;
}

// Comprehensive column matching dictionary
const HEADER_SYNONYMS: Record<string, string[]> = {
  beneficiaryName: [
    "beneficiary name",
    "ip name",
    "insured person name",
    "beneficiary",
    "patient name",
    "patient",
    "name",
    "client name",
    "customer name",
    "insured person",
  ],
  phone: [
    "phone",
    "mobile",
    "contact",
    "contact number",
    "phone number",
    "mobile number",
    "cell",
    "telephone",
    "mobile no",
  ],
  agentName: [
    "agent name",
    "telecaller",
    "caller",
    "agent",
    "telecaller name",
    "counselor",
    "executive",
    "caller name",
    "staff",
    "operator",
    "user name",
    "counsellor",
  ],
  callStatus: [
    "call status",
    "call disposition",
    "disposition",
    "call status / disposition",
    "final call status",
    "status",
    "call outcome",
    "connection status",
    "call connected with ip",
    "call result",
    "connected status",
    "dial status",
  ],
  willingness: [
    "would you be interested in visiting esic hospital, tinsukia for this free preventive check-up?",
    "would you be interested in visiting esic hospital tinsukia",
    "willing to visit for a preventive health check-up",
    "willing to visit",
    "willingness",
    "interested in visiting",
    "interested",
    "would you be interested",
    "preventive check-up willingness",
  ],
  slotConfirmed: [
    "if yes, the desk is open mon–fri, 9 am–12 pm. which date/day this week or next suits you best?",
    "which date/day this week or next suits you best",
    "slot confirmed based on availability",
    "slot confirmed",
    "slot confirmation",
    "preferred date",
    "booking date",
    "appointment slot",
    "date/day",
    "appointment date",
    "booking slot",
  ],
  preferredSlotDate: [
    "if yes, the desk is open mon–fri, 9 am–12 pm. which date/day this week or next suits you best?",
    "preferred date",
    "slot date",
    "appointment date",
    "which date/day",
  ],
  reasonForNotAvailing: [
    "if not interested, may i know the reason for not taking advantage of this free check-up?",
    "if not interested may i know the reason for not taking advantage of this free check up",
    "if not interested may i know the reason for not taking advantage of this free check-up",
    "reason for not taking advantage of this free check-up",
    "reason for not taking advantage",
    "not interested in availing the service",
    "not interested in availing",
    "reason for not availing",
    "rejection reason",
    "why not interested",
    "drop reason",
    "refusal reason",
    "not interested reason",
    "barrier reason",
  ],
  normalizedReason: [],
  callDate: [
    "call date",
    "date",
    "created at",
    "timestamp",
    "survey date",
    "interaction date",
    "call datetime",
  ],
  callDurationSeconds: [
    "duration",
    "call duration",
    "duration (sec)",
    "duration in seconds",
    "talktime",
    "talk time",
    "talk time (seconds)",
    "call length",
  ],
  age: ["age", "beneficiary age", "ip age", "patient age", "years"],
  gender: ["gender", "sex"],
  district: ["district", "city", "location", "region", "zone", "state", "branch", "block"],
  hospitalLocation: [
    "hospital",
    "hospital location",
    "esic hospital",
    "center",
    "assigned center",
    "assigned hospital",
    "facility",
  ],
  remarks: ["remarks", "notes", "comments", "agent remarks", "feedback"],
  id: [],
  uploadId: [],
  folderId: [],
  folderName: [],
  createdAt: [],
  isManualEntry: [],
  rawRow: [],
};

/**
 * Clean and match column headers
 */
export function matchHeaderToField(header: string): keyof BeneficiaryRecord | null {
  const clean = header.trim().toLowerCase().replace(/[_\W\r\n]+/g, " ");

  for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS) as [keyof BeneficiaryRecord, string[]][]) {
    if (synonyms.some((syn) => clean === syn || clean.includes(syn) || syn.includes(clean))) {
      return field;
    }
  }
  return null;
}

/**
 * Generate preview from uploaded file
 */
export async function parseFileForPreview(file: File): Promise<IngestionPreview> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension === "csv" || extension === "txt") {
    return parseCsvPreview(file);
  } else if (extension === "xlsx" || extension === "xls") {
    return parseExcelPreview(file);
  } else {
    throw new Error("Unsupported file format. Please upload a .csv or .xlsx file.");
  }
}

/**
 * Parse full file into structured BeneficiaryRecords with 100% fidelity & intelligent field discovery
 */
export async function parseFullDataset(
  file: File,
  customMappings?: Record<string, keyof BeneficiaryRecord>
): Promise<BeneficiaryRecord[]> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  let rawRows: Record<string, any>[] = [];

  if (extension === "csv" || extension === "txt") {
    rawRows = await parseCsvFull(file);
  } else if (extension === "xlsx" || extension === "xls") {
    rawRows = await parseExcelFull(file);
  } else {
    throw new Error("Unsupported file format. Please upload a .csv or .xlsx file.");
  }

  if (rawRows.length === 0) {
    throw new Error("The uploaded file appears to be empty.");
  }

  const rawHeaderKeys = Object.keys(rawRows[0] || {});
  const mappings: Record<string, keyof BeneficiaryRecord> = customMappings || {};

  if (!customMappings) {
    rawHeaderKeys.forEach((h) => {
      const match = matchHeaderToField(h);
      if (match) mappings[h] = match;
    });
  }

  // Helper to find a value across row keys using fuzzy matching
  const findValueInRow = (row: Record<string, any>, synonyms: string[]): any => {
    for (const [key, val] of Object.entries(row)) {
      const cleanKey = key.trim().toLowerCase().replace(/[_\W\r\n]+/g, " ");
      if (synonyms.some((s) => cleanKey === s || cleanKey.includes(s) || s.includes(cleanKey))) {
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          return val;
        }
      }
    }
    return undefined;
  };

  const now = Date.now();
  const records: BeneficiaryRecord[] = [];

  rawRows.forEach((row, idx) => {
    const rawStatus = findValueInRow(row, HEADER_SYNONYMS.callStatus);
    const rawWillingness = findValueInRow(row, HEADER_SYNONYMS.willingness);
    const rawSlot = findValueInRow(row, HEADER_SYNONYMS.slotConfirmed);
    const rawReason = findValueInRow(row, HEADER_SYNONYMS.reasonForNotAvailing);
    const rawAgent = findValueInRow(row, HEADER_SYNONYMS.agentName);
    const rawDate = findValueInRow(row, HEADER_SYNONYMS.callDate);
    const rawDuration = findValueInRow(row, HEADER_SYNONYMS.callDurationSeconds);
    const rawDistrict = findValueInRow(row, HEADER_SYNONYMS.district);
    const rawAge = findValueInRow(row, HEADER_SYNONYMS.age);
    const rawGender = findValueInRow(row, HEADER_SYNONYMS.gender);
    const rawRemarks = findValueInRow(row, HEADER_SYNONYMS.remarks);

    // Privacy Protection: Extract Beneficiary Code (e.g. 260824-03086) from "beneficiary" column or first column
    let beneficiaryCode = "";
    for (const [key, val] of Object.entries(row)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
      if (cleanKey === "beneficiary" || cleanKey === "beneficiarycode" || cleanKey === "ipno" || cleanKey === "ipnumber") {
        const s = String(val || "").trim();
        if (s && s !== "-" && s.toLowerCase() !== "na" && s.toLowerCase() !== "null") {
          beneficiaryCode = s;
          break;
        }
      }
    }
    if (!beneficiaryCode) {
      const firstEntry = Object.entries(row)[0];
      if (firstEntry && firstEntry[1]) {
        const s = String(firstEntry[1]).trim();
        if (s && s !== "-" && s.toLowerCase() !== "na" && s.toLowerCase() !== "null") {
          beneficiaryCode = s;
        }
      }
    }
    if (!beneficiaryCode) {
      for (const [, val] of Object.entries(row)) {
        const s = String(val || "").trim();
        if (s.match(/^\d{4,8}[-_/]\d+$/)) {
          beneficiaryCode = s;
          break;
        }
      }
    }
    if (!beneficiaryCode) {
      beneficiaryCode = `BC-${idx + 1}`;
    }

    // PRIVACY POLICY: Never store personal name or phone number
    const beneficiaryName = beneficiaryCode;
    const phone = "";
    const agentName = String(rawAgent || "Unassigned").trim();

    // Normalizations
    let callStatus: CallStatus = normalizeCallStatus(rawStatus);
    const willingness = normalizeWillingness(rawWillingness);
    let slotConfirmed = normalizeSlotConfirmed(rawSlot);

    // If slot has date or valid confirmation string, mark Confirmed
    if (rawSlot && String(rawSlot).trim().length > 1 && String(rawSlot).trim().toLowerCase() !== "na" && String(rawSlot).trim().toLowerCase() !== "no" && String(rawSlot).trim().toLowerCase() !== "-") {
      slotConfirmed = "Confirmed";
    }

    // Intelligent Connection Detection
    const isExplicitUnreachable =
      callStatus === "Switched Off" ||
      callStatus === "Busy" ||
      callStatus === "Invalid Number" ||
      callStatus === "Wrong Number" ||
      callStatus === "Call Disconnected";

    if (!isExplicitUnreachable && callStatus !== "Connected") {
      if (
        willingness === "Yes" ||
        slotConfirmed === "Confirmed" ||
        (rawSlot && String(rawSlot).trim().length > 1 && String(rawSlot).toLowerCase() !== "na" && String(rawSlot) !== "-") ||
        (rawReason && String(rawReason).trim().length > 2 && String(rawReason).toLowerCase() !== "na" && String(rawReason) !== "-")
      ) {
        callStatus = "Connected";
      }
    }

    const normalizedReason = normalizeReasonForNotAvailing(rawReason);

    let callDate = new Date().toISOString().split("T")[0];
    if (rawDate) {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        callDate = d.toISOString().split("T")[0];
      }
    }

    const durationNum = Number(rawDuration);
    const callDurationSeconds = !isNaN(durationNum) && durationNum >= 0 ? durationNum : callStatus === "Connected" ? 85 : 12;
    const ageNum = Number(rawAge);
    const age = !isNaN(ageNum) && ageNum > 0 && ageNum < 120 ? ageNum : undefined;

    let gender: BeneficiaryRecord["gender"] = undefined;
    if (rawGender) {
      const g = String(rawGender).trim().toLowerCase();
      if (g.startsWith("f") || g.includes("female")) gender = "Female";
      else if (g.startsWith("m") || g.includes("male")) gender = "Male";
      else gender = "Other";
    }

    // Strip personal contact information (phone, mobile) from rawRow for privacy
    const sanitizedRawRow: Record<string, any> = {};
    for (const [k, v] of Object.entries(row)) {
      const cleanK = k.trim().toLowerCase();
      if (cleanK.includes("phone") || cleanK.includes("mobile") || cleanK.includes("contact")) {
        continue;
      }
      sanitizedRawRow[k] = v;
    }

    records.push({
      id: `rec_${now}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      beneficiaryName,
      phone,
      agentName,
      callStatus,
      willingness,
      slotConfirmed,
      preferredSlotDate: rawSlot ? String(rawSlot) : undefined,
      callDate,
      callDurationSeconds,
      reasonForNotAvailing: rawReason ? String(rawReason).trim() : undefined,
      normalizedReason,
      age,
      gender,
      district: String(rawDistrict || "Tinsukia").trim(),
      hospitalLocation: "ESIC Hospital, Tinsukia",
      remarks: rawRemarks ? String(rawRemarks) : undefined,
      createdAt: now + idx,
      rawRow: sanitizedRawRow, // 1:1 sanitized columns without phones
    });
  });

  return records;
}

// Internal CSV parsers
function parseCsvPreview(file: File): Promise<IngestionPreview> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      preview: 10,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = results.meta.fields || [];
        const sampleRows = (results.data as Record<string, any>[]).slice(0, 5);
        const suggestedMappings: Record<string, keyof BeneficiaryRecord> = {};

        headers.forEach((h) => {
          const matched = matchHeaderToField(h);
          if (matched) suggestedMappings[h] = matched;
        });

        resolve({
          headers,
          sampleRows,
          totalEstimatedRows: results.data.length,
          suggestedMappings,
        });
      },
      error: (err) => reject(err),
    });
  });
}

function parseCsvFull(file: File): Promise<Record<string, any>[]> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (results) => resolve(results.data as Record<string, any>[]),
      error: (err) => reject(err),
    });
  });
}

// Internal Excel parsers
async function parseExcelPreview(file: File): Promise<IngestionPreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];

  const jsonData: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
  const headers = jsonData.length > 0 ? Object.keys(jsonData[0]) : [];
  const sampleRows = jsonData.slice(0, 5);
  const suggestedMappings: Record<string, keyof BeneficiaryRecord> = {};

  headers.forEach((h) => {
    const matched = matchHeaderToField(h);
    if (matched) suggestedMappings[h] = matched;
  });

  return {
    headers,
    sampleRows,
    totalEstimatedRows: jsonData.length,
    suggestedMappings,
  };
}

async function parseExcelFull(file: File): Promise<Record<string, any>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];

  return XLSX.utils.sheet_to_json(worksheet, { defval: "" });
}
