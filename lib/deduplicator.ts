import { BeneficiaryRecord } from "./types";

/**
 * Generate a deterministic fingerprint for a raw row / BeneficiaryRecord
 * Normalizes phone numbers (digits only), names (trimmed lowercase), and key content fields
 */
export function getRowFingerprint(row: Record<string, any>, record?: Partial<BeneficiaryRecord>): string {
  // 1. Extract phone number digits
  const phoneVal =
    record?.phone ||
    row["phone"] ||
    row["contact"] ||
    row["mobile"] ||
    row["Contact Number"] ||
    row["Phone Number"] ||
    row["Mobile Number"] ||
    row["phone number"] ||
    row["contact number"] ||
    "";
  const phoneDigits = String(phoneVal).replace(/\D+/g, "");

  // 2. Extract beneficiary / IP name
  const nameVal =
    record?.beneficiaryName ||
    row["beneficiaryName"] ||
    row["IP Name"] ||
    row["Beneficiary Name"] ||
    row["beneficiary name"] ||
    row["ip name"] ||
    row["name"] ||
    row["patient name"] ||
    "";
  const cleanName = String(nameVal).trim().toLowerCase().replace(/[^a-z0-9]/g, "");

  // 3. Case ID / Sl No if available
  const caseId = row["#"] || row["sl no"] || row["Beneficiary"] || row["QA Code"] || "";
  const cleanCaseId = String(caseId).trim().toLowerCase();

  // If we have a valid phone number (>= 7 digits)
  if (phoneDigits.length >= 7) {
    return `ph:${phoneDigits.slice(-10)}|name:${cleanName}`;
  }

  if (cleanCaseId && cleanName) {
    return `case:${cleanCaseId}|name:${cleanName}`;
  }

  // Fallback: Deterministic fingerprint from all non-empty key-value pairs (excluding auto-generated IDs)
  const nonEmptyPairs = Object.entries(row)
    .filter(([k, v]) => {
      const cleanKey = k.trim().toLowerCase();
      if (cleanKey === "id" || cleanKey === "createdat" || cleanKey === "uploadid" || cleanKey === "#") return false;
      return v !== undefined && v !== null && String(v).trim() !== "" && String(v).trim() !== "-";
    })
    .map(([k, v]) => `${k.trim().toLowerCase()}:${String(v).trim().toLowerCase()}`)
    .sort()
    .join("|");

  return nonEmptyPairs || `empty_row_${Math.random()}`;
}

export interface DeduplicationResult {
  uniqueRecords: BeneficiaryRecord[];
  totalOriginalRows: number;
  internalDuplicatesCount: number;
  existingDbDuplicatesCount: number;
  totalDuplicatesSkipped: number;
  duplicateRowsSummary: { rowNumber: number; reason: string }[];
}

/**
 * Deduplicate records both internally within the same spreadsheet and against existing database records
 */
export function deduplicateRecords(
  newRecords: BeneficiaryRecord[],
  existingDbRecords: BeneficiaryRecord[] = [],
  options: { checkDatabase?: boolean } = { checkDatabase: true }
): DeduplicationResult {
  const seenInFile = new Set<string>();
  const seenInDb = new Set<string>();

  if (options.checkDatabase) {
    existingDbRecords.forEach((r) => {
      const fp = getRowFingerprint(r.rawRow || {}, r);
      if (fp && !fp.startsWith("empty_row_")) {
        seenInDb.add(fp);
      }
    });
  }

  const uniqueRecords: BeneficiaryRecord[] = [];
  let internalDuplicatesCount = 0;
  let existingDbDuplicatesCount = 0;
  const duplicateRowsSummary: { rowNumber: number; reason: string }[] = [];

  newRecords.forEach((rec, idx) => {
    // Check if entire row is empty
    const rawValues = rec.rawRow
      ? Object.values(rec.rawRow).filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
      : [];
    if (rawValues.length === 0) {
      internalDuplicatesCount++;
      return;
    }

    const fp = getRowFingerprint(rec.rawRow || {}, rec);

    // 1. Check duplicate inside the same sheet (Intra-sheet deduplication)
    if (seenInFile.has(fp)) {
      internalDuplicatesCount++;
      duplicateRowsSummary.push({
        rowNumber: idx + 1,
        reason: `Duplicate row in the same spreadsheet (${rec.beneficiaryName} - ${rec.phone})`,
      });
      return;
    }

    // 2. Check duplicate against existing database (Cross-sheet deduplication)
    if (options.checkDatabase && seenInDb.has(fp)) {
      existingDbDuplicatesCount++;
      duplicateRowsSummary.push({
        rowNumber: idx + 1,
        reason: `Record already exists in the database (${rec.beneficiaryName} - ${rec.phone})`,
      });
      return;
    }

    seenInFile.add(fp);
    uniqueRecords.push(rec);
  });

  const totalDuplicatesSkipped = internalDuplicatesCount + existingDbDuplicatesCount;

  return {
    uniqueRecords,
    totalOriginalRows: newRecords.length,
    internalDuplicatesCount,
    existingDbDuplicatesCount,
    totalDuplicatesSkipped,
    duplicateRowsSummary,
  };
}
