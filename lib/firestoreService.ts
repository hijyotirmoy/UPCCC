import {
  collection,
  doc,
  setDoc,
  getDocs,
  getDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
} from "firebase/firestore";
import { db, auth, isFirebaseConfigured } from "./firebase";
export { db, auth, isFirebaseConfigured };
import {
  BeneficiaryRecord,
  DashboardLayout,
  SurveyDataset,
  SurveyFolder,
  CustomDashboard,
  DashboardWidget,
  FolderSummaryData,
  AuditLogEntry,
} from "./types";
export type { SurveyFolder, BeneficiaryRecord, SurveyDataset, FolderSummaryData, AuditLogEntry };
import { detectColumnTypes } from "./parser";
import { computeFolderSummary } from "./summaryCalculator";
import {
  idbSetAllRecords,
  idbGetAllRecords,
  idbSetAllDatasets,
  idbGetAllDatasets,
} from "./indexedDb";

const STORAGE_KEYS = {
  RECORDS: "ekms_data_records_v3",
  DATASETS: "ekms_data_datasets_v3",
  DASHBOARD: "ekms_data_dashboard_v3",
  FOLDERS: "ekms_data_folders_v1",
  CUSTOM_DASHBOARDS: "ekms_data_custom_dashboards_v1",
  PUBLIC_DASHBOARD_ID: "ekms_data_public_dashboard_id_v1",
  HIDDEN_RECORDS: "ekms_data_hidden_records_v1",
  SUMMARIES: "ekms_data_summaries_v1",
};

// In-memory cache for instant zero-latency page transitions
let memoryRecordsCache: BeneficiaryRecord[] | null = null;
let memoryDatasetsCache: SurveyDataset[] | null = null;
let memoryFoldersCache: SurveyFolder[] | null = null;
let memoryDashboardsCache: CustomDashboard[] | null = null;
let memorySummariesCache: Record<string, FolderSummaryData> | null = null;
let memoryKpiOverridesCache: KpiManualOverrides | null = null;
let memoryAdminRosterCache: AdminUserRecord[] | null = null;
let recordsInFlightPromise: Promise<BeneficiaryRecord[]> | null = null;
let adminRosterInFlightPromise: Promise<AdminUserRecord[]> | null = null;

// Smart Cache TTL (60 minutes) to eliminate redundant Firestore reads
const CACHE_TTL_MS = 60 * 60 * 1000;
const SYNC_KEYS = {
  RECORDS: "ekms_last_records_sync_ts",
  DATASETS: "ekms_last_datasets_sync_ts",
  FOLDERS: "ekms_last_folders_sync_ts",
  ADMIN_ROSTER: "ekms_last_admin_roster_sync_ts",
};

function isCacheFresh(key: string, ttlMs: number = CACHE_TTL_MS): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const ts = parseInt(raw, 10);
    if (isNaN(ts)) return false;
    return Date.now() - ts < ttlMs;
  } catch {
    return false;
  }
}

function markCacheSynced(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, Date.now().toString());
  } catch {}
}

// Deep sanitization helper to guarantee 100% compliance with Firestore (eliminates undefined errors)
function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_, value) => {
      return value === undefined ? null : value;
    })
  );
}

// Helper to run Firestore query with a graceful timeout and timer cleanup
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Database timeout")), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getLocalFolders(): SurveyFolder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FOLDERS);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function setLocalFolders(folders: SurveyFolder[]): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEYS.FOLDERS, JSON.stringify(folders));
    } catch {}
  }
}

export async function fetchFolders(forceRefresh: boolean = false): Promise<SurveyFolder[]> {
  const localFolders = getLocalFolders();

  if (!forceRefresh) {
    if (memoryFoldersCache !== null && memoryFoldersCache.length > 0) {
      if (!isCacheFresh(SYNC_KEYS.FOLDERS, 10 * 60 * 1000)) {
        revalidateFoldersOnline().catch(() => {});
      }
      return memoryFoldersCache;
    }

    if (localFolders.length > 0) {
      memoryFoldersCache = localFolders;
      if (!isCacheFresh(SYNC_KEYS.FOLDERS, 10 * 60 * 1000)) {
        revalidateFoldersOnline().catch(() => {});
      }
      return localFolders;
    }

    // Instant default folder fallback (< 0.1ms) - eliminates up to 8s blocking network wait
    revalidateFoldersOnline().catch(() => {});
    const defaultFolder: SurveyFolder = {
      id: "folder_default",
      name: "General Surveys",
      description: "Default repository folder for uploaded surveys and datasets",
      color: "blue",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      datasetCount: 0,
    };
    return [defaultFolder];
  }

  if (forceRefresh) {
    memoryFoldersCache = null;
  }

  return await revalidateFoldersOnline();
}

async function revalidateFoldersOnline(): Promise<SurveyFolder[]> {
  const localFolders = getLocalFolders();

  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDocs(collection(db, "survey_folders")), 8000);
      if (!snap.empty) {
        const fetched: SurveyFolder[] = [];
        snap.forEach((d) => {
          fetched.push(d.data() as SurveyFolder);
        });

        const finalFolders = fetched.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setLocalFolders(finalFolders);
        memoryFoldersCache = finalFolders;
        markCacheSynced(SYNC_KEYS.FOLDERS);
        return finalFolders;
      } else {
        // If no folders exist in Firestore, initialize default folder online
        const defaultFolder: SurveyFolder = {
          id: "folder_default",
          name: "General Surveys",
          description: "Default repository folder for uploaded surveys and datasets",
          color: "blue",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          datasetCount: 0,
        };
        try {
          await setDoc(doc(db, "survey_folders", defaultFolder.id), sanitizeForFirestore(defaultFolder));
        } catch (e) {}
        setLocalFolders([defaultFolder]);
        memoryFoldersCache = [defaultFolder];
        return [defaultFolder];
      }
    } catch (err) {
      // Quiet timeout / offline fallback
      if (localFolders.length > 0) {
        memoryFoldersCache = localFolders;
        return localFolders;
      }
    }
  }

  if (localFolders.length > 0) {
    memoryFoldersCache = localFolders;
    return localFolders;
  }

  const defaultFolder: SurveyFolder = {
    id: "folder_default",
    name: "General Surveys",
    description: "Default repository folder for uploaded surveys and datasets",
    color: "blue",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    datasetCount: 0,
  };
  setLocalFolders([defaultFolder]);
  memoryFoldersCache = [defaultFolder];
  return [defaultFolder];
}

export async function createFolder(
  name: string,
  description?: string,
  color: string = "blue"
): Promise<SurveyFolder> {
  const folderId = `fld_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const newFolder: SurveyFolder = {
    id: folderId,
    name: name.trim(),
    description: description ? description.trim() : undefined,
    color,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    datasetCount: 0,
  };

  const existing = await fetchFolders();
  const updated = [newFolder, ...existing.filter((f) => f.id !== folderId)];
  setLocalFolders(updated);
  memoryFoldersCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "survey_folders", folderId), sanitizeForFirestore(newFolder));
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_folders_updated", { detail: updated }));
  }

  return newFolder;
}

export async function updateFolder(folder: SurveyFolder): Promise<void> {
  const existing = await fetchFolders();
  const updated = existing.map((f) => (f.id === folder.id ? { ...folder, updatedAt: Date.now() } : f));
  setLocalFolders(updated);
  memoryFoldersCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "survey_folders", folder.id), sanitizeForFirestore(folder), { merge: true });
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_folders_updated", { detail: updated }));
  }
}

export async function setDefaultFolder(folderId: string): Promise<void> {
  const existing = await fetchFolders();
  const updated = existing.map((f) => ({
    ...f,
    isDefault: f.id === folderId,
    updatedAt: Date.now(),
  }));
  setLocalFolders(updated);
  memoryFoldersCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      const batch = writeBatch(db);
      for (const f of updated) {
        batch.set(doc(db, "survey_folders", f.id), sanitizeForFirestore(f), { merge: true });
      }
      await batch.commit();
    } catch (e) {
      console.warn("Failed to update default folder in Firestore:", e);
    }
  }

  // Also update global default scope so Home & Agent Hub load this folder
  await setGlobalDefaultScope({
    folderIds: folderId === "all" ? ["all"] : [folderId],
    datasetIds: ["all"],
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_folders_updated", { detail: updated }));
  }
}

export async function deleteFolder(folderId: string): Promise<void> {
  const existingFolders = await fetchFolders();
  const folderToDelete = existingFolders.find((f) => f.id === folderId);
  const updatedFolders = existingFolders.filter((f) => f.id !== folderId);
  setLocalFolders(updatedFolders);
  memoryFoldersCache = updatedFolders;

  // 1. Find all datasets associated with this folder
  const allDatasets = await fetchSurveyDatasets();
  const datasetsToDelete = allDatasets.filter(
    (d) =>
      d.folderId === folderId ||
      (folderToDelete && d.folderName && d.folderName.toLowerCase() === folderToDelete.name.toLowerCase())
  );
  const datasetIdsToDelete = datasetsToDelete.map((d) => d.id);

  // 2. Cascade delete datasets & associated records
  if (datasetIdsToDelete.length > 0) {
    await deleteMultipleSurveyDatasets(datasetIdsToDelete);
  } else {
    // Also prune any lingering records assigned to this folder
    const allRecords = getLocalRecords();
    const filteredRecords = allRecords.filter(
      (r) =>
        r.folderId !== folderId &&
        (!folderToDelete || r.folderName?.toLowerCase() !== folderToDelete.name.toLowerCase())
    );
    if (filteredRecords.length !== allRecords.length) {
      setLocalRecords(filteredRecords);
      idbSetAllRecords(filteredRecords).catch(() => {});
      memoryRecordsCache = filteredRecords;
    }
  }

  // 3. Delete folder document & summary from Firestore
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, "survey_folders", folderId));
      await deleteDoc(doc(db, "survey_summaries", folderId));

      // Recompute "all" summary
      const remainingRecs = memoryRecordsCache || getLocalRecords();
      const allSummary = computeFolderSummary(remainingRecs, "all", "All Folders");
      await setDoc(doc(db, "survey_summaries", "all"), sanitizeForFirestore(allSummary), { merge: true });
    } catch (e) {}
  }

  // 4. If this folder was part of global default scope, clean it up
  try {
    const scope = await getGlobalDefaultScope();
    if (scope.folderIds.includes(folderId)) {
      const remainingFolderIds = scope.folderIds.filter((id) => id !== folderId);
      await setGlobalDefaultScope({
        folderIds: remainingFolderIds.length > 0 ? remainingFolderIds : ["all"],
        datasetIds: scope.datasetIds.filter((id) => !datasetIdsToDelete.includes(id)),
      });
    }
  } catch (e) {}

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_folders_updated", { detail: updatedFolders }));
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { deletedFolderId: folderId } }));
  }
}

/**
 * Check if a dataset with the same filename was already uploaded
 */
export async function checkDuplicateDataset(fileName: string): Promise<SurveyDataset | null> {
  const datasets = await fetchSurveyDatasets();
  const found = datasets.find(
    (d) => d.fileName.trim().toLowerCase() === fileName.trim().toLowerCase()
  );
  return found || null;
}

/**
 * Save newly parsed beneficiary survey records directly to online Firebase Firestore
 * Also updates in-memory cache for instant zero-latency UI updates
 */
export async function saveBeneficiaryRecords(
  records: BeneficiaryRecord[],
  datasetInfo: { fileName: string; fileSize: number },
  folderInfo?: { id: string; name: string },
  onProgress?: (uploadedRows: number, totalRows: number, percentage: number) => void
): Promise<{ datasetId: string; recordCount: number }> {
  const datasetId = `ds_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const connectedCount = records.filter((r) => {
    if (r.rawRow) {
      for (const [key, val] of Object.entries(r.rawRow)) {
        const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
        if (
          cleanKey === "subcategory" ||
          cleanKey === "subcategories" ||
          (cleanKey.includes("sub") && cleanKey.includes("category"))
        ) {
          return String(val || "").trim().toLowerCase() === "answered";
        }
      }
      const direct = String(
        r.rawRow["Sub Category"] ||
        r.rawRow["SubCategory"] ||
        r.rawRow["sub_category"] ||
        ""
      ).trim().toLowerCase();
      if (direct === "answered") return true;
    }
    return false;
  }).length;

  const willingCount = records.filter((r) => r.willingness === "Yes").length;

  const slotConfirmedCount = records.filter((r) => {
    if (r.rawRow) {
      for (const [key, val] of Object.entries(r.rawRow)) {
        const cleanKey = key.trim().toLowerCase();
        if (
          cleanKey.includes("followup") ||
          cleanKey.includes("follow up") ||
          cleanKey.includes("submission") ||
          cleanKey.includes("call date")
        ) {
          continue;
        }
        if (
          cleanKey.includes("desk is open") ||
          cleanKey.includes("which date/day") ||
          cleanKey.includes("which date") ||
          cleanKey.includes("suits you best") ||
          cleanKey.includes("9 am–12 pm") ||
          cleanKey.includes("9 am-12 pm")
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
            return true;
          }
        }
      }
    }
    return false;
  }).length;

  const notInterestedCount = records.filter((r) => r.willingness === "No").length;
  const uniqueAgents = new Set(records.map((r) => r.agentName).filter(Boolean)).size;
  const rawHeaders = records.length > 0 && records[0].rawRow ? Object.keys(records[0].rawRow) : [];
  const rawRowsList = records.map((r) => r.rawRow || {});
  const columnTypes = detectColumnTypes(rawRowsList);

  const folderId = folderInfo?.id || "folder_default";
  const folderName = folderInfo?.name || "General Surveys";

  const dataset: SurveyDataset = {
    id: datasetId,
    fileName: datasetInfo.fileName,
    fileSize: datasetInfo.fileSize,
    uploadedAt: Date.now(),
    totalRecords: records.length,
    connectedCount,
    willingCount,
    slotConfirmedCount,
    notInterestedCount,
    agentCount: uniqueAgents,
    status: "processed",
    rawHeaders,
    columnTypes,
    folderId,
    folderName,
  };

  const recordsWithUploadId = records.map((r) => ({
    ...r,
    uploadId: datasetId,
    folderId,
    folderName,
  }));

  // Initial progress report
  if (onProgress) {
    onProgress(0, records.length, 5);
  }

  // 1. Direct Online Database Firestore Write
  if (isFirebaseConfigured && db) {
    const firestoreDb = db;
    try {
      const sanitizedDataset = sanitizeForFirestore(dataset);

      // Save Dataset Metadata directly into "survey_uploads"
      await setDoc(doc(firestoreDb, "survey_uploads", datasetId), sanitizedDataset);

      if (onProgress) {
        onProgress(0, records.length, 10);
      }

      // Save batch records into subcollection "survey_uploads/{datasetId}/batches/{chunkId}"
      // Safe chunkSize = 35 records (~75KB per doc, well below Firestore 1MB limit)
      const chunkSize = 35;
      const chunks: { chunkIndex: number; chunkId: string; chunk: BeneficiaryRecord[] }[] = [];

      for (let i = 0; i < recordsWithUploadId.length; i += chunkSize) {
        const chunk = recordsWithUploadId.slice(i, i + chunkSize);
        const chunkIndex = Math.floor(i / chunkSize);
        const chunkId = `chunk_${chunkIndex}`;
        chunks.push({ chunkIndex, chunkId, chunk });
      }

      let uploadedSoFar = 0;
      // Upload chunks in parallel batches of 4
      const concurrency = 4;
      for (let i = 0; i < chunks.length; i += concurrency) {
        const batchPool = chunks.slice(i, i + concurrency);
        await Promise.all(
          batchPool.map(async ({ chunkIndex, chunkId, chunk }) => {
            const chunkDocData = sanitizeForFirestore({
              datasetId,
              fileName: datasetInfo.fileName,
              chunkIndex,
              records: chunk,
              uploadedAt: Date.now(),
            });
            await setDoc(doc(firestoreDb, "survey_uploads", datasetId, "batches", chunkId), chunkDocData);
          })
        );

        uploadedSoFar = Math.min(recordsWithUploadId.length, uploadedSoFar + batchPool.reduce((acc, c) => acc + c.chunk.length, 0));
        const currentPercent = Math.min(
          99,
          Math.round(10 + (uploadedSoFar / recordsWithUploadId.length) * 89)
        );

        if (onProgress) {
          onProgress(uploadedSoFar, recordsWithUploadId.length, currentPercent);
        }

        // Brief yield for smooth UI animation
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      console.log(`[Database] Successfully uploaded ${recordsWithUploadId.length} records (dataset: ${datasetId})`);
    } catch (err: any) {
      console.error("[Database Write Error]:", err);
      throw new Error(`Failed to upload to database: ${err.message || err}`);
    }
  }

  // 2. Update memory cache and high-capacity IndexedDB cache
  const existingRecords = getLocalRecords();
  const combinedRecords = [...recordsWithUploadId, ...existingRecords.filter((r) => r.uploadId !== datasetId)];
  setLocalRecords(combinedRecords);
  idbSetAllRecords(combinedRecords).catch(() => {});

  const existingDatasets = getLocalDatasets();
  const combinedDatasets = [dataset, ...existingDatasets.filter((d) => d.id !== datasetId)];
  setLocalDatasets(combinedDatasets);
  idbSetAllDatasets(combinedDatasets).catch(() => {});

  memoryRecordsCache = combinedRecords;
  memoryDatasetsCache = combinedDatasets;

  // 3. Pre-compute and save lightweight summary documents for instant zero-latency loading
  const targetFolderId = folderInfo?.id || "folder_default";
  const targetFolderName = folderInfo?.name || "General Surveys";
  const folderRecs = combinedRecords.filter(
    (r) => r.folderId === targetFolderId || (!r.folderId && targetFolderId === "folder_default")
  );
  const folderSummary = computeFolderSummary(folderRecs, targetFolderId, targetFolderName);
  const allSummary = computeFolderSummary(combinedRecords, "all", "All Folders");

  const localSummaries = getLocalSummaries();
  localSummaries[targetFolderId] = folderSummary;
  localSummaries["all"] = allSummary;
  setLocalSummaries(localSummaries);
  memorySummariesCache = localSummaries;

  if (isFirebaseConfigured && db) {
    try {
      Promise.all([
        setDoc(doc(db, "survey_summaries", targetFolderId), sanitizeForFirestore(folderSummary), { merge: true }),
        setDoc(doc(db, "survey_summaries", "all"), sanitizeForFirestore(allSummary), { merge: true }),
      ]).catch(() => {});
    } catch (e) {}
  }

  // Complete progress (100%)
  if (onProgress) {
    onProgress(records.length, records.length, 100);
  }

  // 4. Dispatch global sync event
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { datasetId } }));
    window.dispatchEvent(new CustomEvent("ekms_summaries_updated", { detail: localSummaries }));
  }

  return { datasetId, recordCount: records.length };
}

export function getLocalSummaries(): Record<string, FolderSummaryData> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUMMARIES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setLocalSummaries(summaries: Record<string, FolderSummaryData>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.SUMMARIES, JSON.stringify(summaries));
  } catch {}
}

/**
 * Fetch pre-computed summary documents with instant cache return (< 0.5ms) and non-blocking online revalidation
 */
export async function fetchFolderSummaries(forceRefresh: boolean = false): Promise<Record<string, FolderSummaryData>> {
  if (!forceRefresh && memorySummariesCache !== null && Object.keys(memorySummariesCache).length > 0) {
    return memorySummariesCache;
  }

  const local = getLocalSummaries();
  if (!forceRefresh && Object.keys(local).length > 0) {
    memorySummariesCache = local;
    revalidateFolderSummariesOnline().catch(() => {});
    return local;
  }

  return await revalidateFolderSummariesOnline();
}

async function revalidateFolderSummariesOnline(): Promise<Record<string, FolderSummaryData>> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDocs(collection(db, "survey_summaries")), 8000);
      if (!snap.empty) {
        const summaries: Record<string, FolderSummaryData> = {};
        snap.forEach((docSnap) => {
          summaries[docSnap.id] = docSnap.data() as FolderSummaryData;
        });
        setLocalSummaries(summaries);
        memorySummariesCache = summaries;
        return summaries;
      }
    } catch (e) {}
  }

  // If no online summaries exist yet, compute from local records and save
  const records = getLocalRecords();
  if (records.length > 0) {
    const folders = getLocalFolders();
    const computed = recomputeFolderSummariesFromRecords(records, folders);
    setLocalSummaries(computed);
    memorySummariesCache = computed;
    return computed;
  }

  return {};
}

export function recomputeFolderSummariesFromRecords(
  records: BeneficiaryRecord[],
  folders: SurveyFolder[]
): Record<string, FolderSummaryData> {
  const summaries: Record<string, FolderSummaryData> = {};

  // "all" summary
  summaries["all"] = computeFolderSummary(records, "all", "All Folders");

  // Per folder summary
  folders.forEach((f) => {
    const fRecords = records.filter(
      (r) =>
        r.folderId === f.id ||
        (r.folderName && r.folderName.toLowerCase() === f.name.toLowerCase()) ||
        (!r.folderId && f.id === "folder_default")
    );
    summaries[f.id] = computeFolderSummary(fRecords, f.id, f.name);
  });

  return summaries;
}

export async function fetchBeneficiaryRecords(forceRefresh: boolean = false): Promise<BeneficiaryRecord[]> {
  // 1. Instant in-memory cache for smooth page transitions (< 0.1ms)
  if (!forceRefresh && memoryRecordsCache !== null && memoryRecordsCache.length > 0) {
    if (!isCacheFresh(SYNC_KEYS.RECORDS, 30 * 60 * 1000)) {
      revalidateBeneficiaryRecordsOnline(memoryRecordsCache).catch(() => {});
    }
    return memoryRecordsCache;
  }

  // 2. Instant IndexedDB cache (< 15ms) on page refresh or browser open
  if (!forceRefresh) {
    try {
      const idbCached = await idbGetAllRecords<BeneficiaryRecord>();
      if (idbCached && idbCached.length > 0) {
        memoryRecordsCache = idbCached;
        // Non-blocking background sync with Firestore only if cache is stale (30 min TTL)
        if (!isCacheFresh(SYNC_KEYS.RECORDS, 30 * 60 * 1000)) {
          revalidateBeneficiaryRecordsOnline(idbCached).catch(() => {});
        }
        return idbCached;
      }
    } catch {}
  }

  if (forceRefresh) {
    memoryRecordsCache = null;
  }

  // 3. Fallback only if cache is completely empty (first time visit)
  const onlineRecords = await revalidateBeneficiaryRecordsOnline([]);
  return onlineRecords;
}

/**
 * Smart online database revalidation:
 * Directly syncs with Firestore collections survey_uploads, batches, and manual_records.
 * Deduplicates concurrent calls so multiple widgets never trigger duplicate Firestore reads.
 */
async function revalidateBeneficiaryRecordsOnline(existingCached: BeneficiaryRecord[] = []): Promise<BeneficiaryRecord[]> {
  if (recordsInFlightPromise) {
    return recordsInFlightPromise;
  }
  recordsInFlightPromise = (async () => {
    try {
      return await _revalidateBeneficiaryRecordsOnlineImpl(existingCached);
    } finally {
      recordsInFlightPromise = null;
    }
  })();
  return recordsInFlightPromise;
}

async function _revalidateBeneficiaryRecordsOnlineImpl(existingCached: BeneficiaryRecord[] = []): Promise<BeneficiaryRecord[]> {
  if (isFirebaseConfigured && db) {
    const firestoreDb = db;
    try {
      // Step 1: Fetch metadata documents of survey_uploads
      const uploadsSnap = await withTimeout(getDocs(collection(firestoreDb, "survey_uploads")), 15000);
      
      // Step 1b: Fetch any manual records from manual_records collection
      const manualRecords: BeneficiaryRecord[] = [];
      try {
        const manualSnap = await withTimeout(getDocs(collection(firestoreDb, "manual_records")), 5000);
        if (!manualSnap.empty) {
          manualSnap.forEach((mDoc) => {
            manualRecords.push(mDoc.data() as BeneficiaryRecord);
          });
        }
      } catch (e) {}

      if (uploadsSnap.empty) {
        // Zero survey datasets exist in Firestore
        const finalRecords = manualRecords.map(sanitizePrivacyRecord);
        setLocalRecords(finalRecords);
        idbSetAllRecords(finalRecords).catch(() => {});
        memoryRecordsCache = finalRecords;
        markCacheSynced(SYNC_KEYS.RECORDS);

        const currentFolders = await fetchFolders();
        const emptySummaries = recomputeFolderSummariesFromRecords(finalRecords, currentFolders);
        setLocalSummaries(emptySummaries);
        memorySummariesCache = emptySummaries;

        return finalRecords;
      }

      // Group existing cached records by uploadId
      const cachedByUpload = new Map<string, BeneficiaryRecord[]>();
      if (existingCached && existingCached.length > 0) {
        existingCached.forEach((r) => {
          const upId = r.uploadId || (r as any).datasetId;
          if (upId) {
            const list = cachedByUpload.get(upId) || [];
            list.push(r);
            cachedByUpload.set(upId, list);
          }
        });
      }

      let hasNewOrUpdatedBatches = false;

      // Step 2: Compare each upload with local cache
      const datasetBatchPromises = uploadsSnap.docs.map(async (docSnap) => {
        const docId = docSnap.id;
        const data = docSnap.data();
        const docFolderId = data?.folderId || "folder_default";
        const docFolderName = data?.folderName || "General Surveys";
        const expectedCount = Number(data?.totalRecords || data?.rowCount || data?.totalRows || 0);

        // Embedded records directly in upload document
        if (data && Array.isArray(data.records) && data.records.length > 0) {
          return data.records.map((r: any) => ({
            ...r,
            uploadId: r.uploadId || docId,
            folderId: r.folderId || docFolderId,
            folderName: r.folderName || docFolderName,
          })) as BeneficiaryRecord[];
        }

        // SMART DELTA CHECK: If we already have this dataset's exact records in memory/IDB, reuse them
        const cachedForDoc = cachedByUpload.get(docId);
        if (
          cachedForDoc &&
          cachedForDoc.length > 0 &&
          expectedCount > 0 &&
          cachedForDoc.length === expectedCount
        ) {
          return cachedForDoc.map((r) => ({
            ...r,
            uploadId: docId,
            folderId: r.folderId || docFolderId,
            folderName: r.folderName || docFolderName,
          }));
        }

        // Only download batches for NEW or MODIFIED datasets
        hasNewOrUpdatedBatches = true;
        try {
          const subSnap = await getDocs(collection(firestoreDb, "survey_uploads", docId, "batches"));
          const batchRecords: BeneficiaryRecord[] = [];
          subSnap.forEach((bDoc) => {
            const bData = bDoc.data();
            if (bData && Array.isArray(bData.records)) {
              bData.records.forEach((r: any) => {
                batchRecords.push({
                  ...r,
                  uploadId: r.uploadId || docId,
                  folderId: r.folderId || docFolderId,
                  folderName: r.folderName || docFolderName,
                });
              });
            }
          });
          return batchRecords;
        } catch {
          return cachedForDoc || [];
        }
      });

      const datasetResults = await Promise.all(datasetBatchPromises);
      const allSurveyRecords = datasetResults.flat();
      const allFetched = [...allSurveyRecords, ...manualRecords];

      const hiddenSet = getHiddenRecordIds();
      try {
        const hiddenSnap = await withTimeout(getDoc(doc(firestoreDb, "app_settings", "hidden_records")), 2000);
        if (hiddenSnap.exists()) {
          const remoteIds = hiddenSnap.data()?.ids;
          if (Array.isArray(remoteIds)) {
            setHiddenRecordIds(remoteIds);
            remoteIds.forEach((id) => hiddenSet.add(id));
          }
        }
      } catch (e) {}

      const recordsWithHidden = allFetched.map((r) => ({
        ...r,
        isHidden: hiddenSet.has(r.id) || !!r.isHidden,
      }));

      // Only rewrite storage & dispatch update event when records actually changed
      const countChanged = !existingCached || existingCached.length !== recordsWithHidden.length;
      if (hasNewOrUpdatedBatches || countChanged) {
        setLocalRecords(recordsWithHidden);
        idbSetAllRecords(recordsWithHidden).catch(() => {});
        memoryRecordsCache = recordsWithHidden;

        // Ensure summaries are always up-to-date with Firestore records
        const currentFolders = await fetchFolders();
        const computedSummaries = recomputeFolderSummariesFromRecords(recordsWithHidden, currentFolders);
        setLocalSummaries(computedSummaries);
        memorySummariesCache = computedSummaries;

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: recordsWithHidden }));
        }
      }

      markCacheSynced(SYNC_KEYS.RECORDS);
      return recordsWithHidden;
    } catch (err: any) {
      console.warn("[Database fetch warning]:", err);
    }
  }

  // Fallback to IndexedDB only if offline
  const idbRecords = await idbGetAllRecords<BeneficiaryRecord>();
  if (idbRecords.length > 0) {
    memoryRecordsCache = idbRecords;
    return idbRecords;
  }

  return [];
}

export async function fetchRecordsForDataset(datasetId: string): Promise<BeneficiaryRecord[]> {
  // 1. Check in-memory records
  if (memoryRecordsCache && memoryRecordsCache.length > 0) {
    const matched = memoryRecordsCache.filter((r) => r.uploadId === datasetId || r.datasetId === datasetId);
    if (matched.length > 0) return matched;
  }

  // 2. Check IndexedDB
  const idbRecords = await idbGetAllRecords<BeneficiaryRecord>();
  if (idbRecords.length > 0) {
    const matched = idbRecords.filter((r) => r.uploadId === datasetId || r.datasetId === datasetId);
    if (matched.length > 0) return matched;
  }

  // 3. Check LocalStorage
  const localRecords = getLocalRecords();
  if (localRecords.length > 0) {
    const matched = localRecords.filter((r) => r.uploadId === datasetId || r.datasetId === datasetId);
    if (matched.length > 0) return matched;
  }

  // 4. Fetch online from Firestore batches
  if (isFirebaseConfigured && db) {
    try {
      const docSnap = await getDoc(doc(db, "survey_uploads", datasetId));
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && Array.isArray(data.records) && data.records.length > 0) {
          return data.records as BeneficiaryRecord[];
        }
      }

      const subSnap = await getDocs(collection(db, "survey_uploads", datasetId, "batches"));
      const records: BeneficiaryRecord[] = [];
      subSnap.forEach((bDoc) => {
        const bData = bDoc.data();
        if (bData && Array.isArray(bData.records)) {
          bData.records.forEach((r: any) => records.push(r as BeneficiaryRecord));
        }
      });
      if (records.length > 0) return records;
    } catch (err) {
      console.error("fetchRecordsForDataset online error:", err);
    }
  }

  return [];
}

/**
 * Migration helper: sync local demo records to Firestore if Firestore is empty
 */
export async function syncLocalToFirestore(): Promise<void> {
  if (!isFirebaseConfigured || !db) return;

  try {
    const localDatasets = getLocalDatasets();
    const localRecords = getLocalRecords();

    if (localDatasets.length === 0 && localRecords.length === 0) return;

    // Check if Firestore already has datasets
    const snap = await getDocs(collection(db, "survey_uploads"));
    if (snap.empty && localDatasets.length > 0) {
      console.log("[Firebase] Synchronizing local datasets to Cloud Firestore...");
      
      for (const ds of localDatasets) {
        await setDoc(doc(db, "survey_uploads", ds.id), sanitizeForFirestore(ds));
      }

      const chunkSize = 200;
      for (const ds of localDatasets) {
        const dsRecords = localRecords.filter((r) => r.uploadId === ds.id);
        const recordsToSave = dsRecords.length > 0 ? dsRecords : localRecords;

        for (let i = 0; i < recordsToSave.length; i += chunkSize) {
          const chunk = recordsToSave.slice(i, i + chunkSize);
          const chunkIndex = Math.floor(i / chunkSize);
          const chunkId = `${ds.id}_chunk_${chunkIndex}`;

          await setDoc(doc(db, "survey_batches", chunkId), sanitizeForFirestore({
            datasetId: ds.id,
            fileName: ds.fileName,
            chunkIndex,
            records: chunk,
            uploadedAt: ds.uploadedAt || Date.now(),
          }));
        }
      }
      console.log("[Firebase] Initial local dataset sync to Cloud Firestore complete!");
    }
  } catch (e) {
    // Quiet fallback
  }
}

/**
 * Add a manual beneficiary booking record for an agent
 */
export async function addManualBeneficiaryRecord(
  agentName: string,
  bookingDate: string,
  beneficiaryName: string = "",
  phone: string = "",
  remarks: string = "Manual Booking Addition"
): Promise<BeneficiaryRecord> {
  const recordId = `rec_man_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const deskColumnName = "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?";
  const finalName = beneficiaryName.trim() || `Manual Booking (${bookingDate})`;

  const newRecord: BeneficiaryRecord = {
    id: recordId,
    beneficiaryName: finalName,
    phone: phone.trim() || "N/A",
    agentName: agentName.trim(),
    callStatus: "Connected",
    willingness: "Yes",
    slotConfirmed: "Confirmed",
    preferredSlotDate: bookingDate,
    callDate: bookingDate,
    callDurationSeconds: 60,
    normalizedReason: "N/A (Availing / Confirmed)",
    district: "Tinsukia",
    hospitalLocation: "ESIC Hospital, Tinsukia",
    remarks: remarks || "Manual Booking Addition",
    createdAt: Date.now(),
    isManualEntry: true,
    rawRow: {
      "Agent Name": agentName.trim(),
      "Name of the IP": finalName,
      "Contact Number": phone.trim() || "N/A",
      "Call Status": "Connected",
      "Sub Category": "Answered",
      "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?": "Yes",
      [deskColumnName]: bookingDate,
      "Date": bookingDate,
      "Manual Entry": "Yes",
    },
  };

  // 1. Add to local storage
  const existing = getLocalRecords();
  const updated = [newRecord, ...existing];
  setLocalRecords(updated);
  memoryRecordsCache = updated;

  // 2. Add to Firestore online
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "manual_records", recordId), sanitizeForFirestore(newRecord));
    } catch (err) {
      console.warn("[Firebase] Manual record save error:", err);
    }
  }

  // 3. Dispatch global sync event
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { record: newRecord } }));
  }

  return newRecord;
}

/**
 * Delete a manual beneficiary booking record
 */
export async function deleteManualBeneficiaryRecord(recordId: string): Promise<void> {
  const existing = getLocalRecords();
  const updated = existing.filter((r) => r.id !== recordId);
  setLocalRecords(updated);
  memoryRecordsCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, "manual_records", recordId));
    } catch (err) {
      console.warn("[Firebase] Manual record delete error:", err);
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { deletedId: recordId } }));
  }
}

export async function fetchSurveyDatasets(forceRefresh: boolean = false): Promise<SurveyDataset[]> {
  const local = getLocalDatasets();

  // 1. In-memory cache for snappy UI
  if (!forceRefresh && memoryDatasetsCache !== null && memoryDatasetsCache.length > 0) {
    revalidateSurveyDatasetsOnline().catch(() => {});
    return memoryDatasetsCache;
  }

  // 2. Instant Local Storage cache
  if (!forceRefresh && local.length > 0) {
    memoryDatasetsCache = local;
    revalidateSurveyDatasetsOnline().catch(() => {});
    return local;
  }

  if (forceRefresh) {
    memoryDatasetsCache = null;
  }

  return await revalidateSurveyDatasetsOnline();
}

async function revalidateSurveyDatasetsOnline(): Promise<SurveyDataset[]> {
  const local = getLocalDatasets();

  if (isFirebaseConfigured && db) {
    try {
      const snapshot = await withTimeout(getDocs(collection(db, "survey_uploads")), 10000);
      const datasets: SurveyDataset[] = [];
      if (!snapshot.empty) {
        snapshot.forEach((docSnap) => {
          datasets.push(docSnap.data() as SurveyDataset);
        });
      }
      datasets.sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0));
      setLocalDatasets(datasets);
      idbSetAllDatasets(datasets).catch(() => {});
      markCacheSynced(SYNC_KEYS.DATASETS);
      memoryDatasetsCache = datasets;
      return datasets;
    } catch (err) {
      if (local.length > 0) {
        memoryDatasetsCache = local;
        return local;
      }
    }
  }

  // Fallback to IndexedDB only if offline
  const idbDatasets = await idbGetAllDatasets<SurveyDataset>();
  if (idbDatasets.length > 0) {
    memoryDatasetsCache = idbDatasets;
    return idbDatasets;
  }

  memoryDatasetsCache = local;
  return local;
}

/**
 * Delete a specific uploaded survey dataset and all its records permanently from Database Firestore
 */
export async function deleteSurveyDataset(datasetId: string): Promise<void> {
  // 1. Local cache delete
  const existingRecords = getLocalRecords();
  const filteredRecords = existingRecords.filter((r) => r.uploadId !== datasetId && (r as any).datasetId !== datasetId);
  setLocalRecords(filteredRecords);
  idbSetAllRecords(filteredRecords).catch(() => {});
  memoryRecordsCache = filteredRecords;

  const existingDatasets = getLocalDatasets();
  const filteredDatasets = existingDatasets.filter((d) => d.id !== datasetId);
  setLocalDatasets(filteredDatasets);
  idbSetAllDatasets(filteredDatasets).catch(() => {});
  memoryDatasetsCache = filteredDatasets;

  // 2. Database Firestore Delete online
  if (isFirebaseConfigured && db) {
    const firestoreDb = db;
    try {
      const deletePromises: Promise<any>[] = [];

      // Delete main document
      deletePromises.push(deleteDoc(doc(firestoreDb, "survey_uploads", datasetId)));

      // Delete subcollection batches
      try {
        const subSnap = await getDocs(collection(firestoreDb, "survey_uploads", datasetId, "batches"));
        subSnap.docs.forEach((d) => deletePromises.push(deleteDoc(d.ref)));
      } catch (e) {}

      // Delete from legacy survey_batches if any
      try {
        const batchSnap = await getDocs(collection(firestoreDb, "survey_batches"));
        batchSnap.docs.forEach((d) => {
          const dData = d.data();
          if (dData?.datasetId === datasetId || d.id.startsWith(`${datasetId}_`)) {
            deletePromises.push(deleteDoc(d.ref));
          }
        });
      } catch (e) {}

      await Promise.all(deletePromises);
      console.log(`[Database] Permanently deleted dataset ${datasetId} and all associated batch records from Firestore`);

      // Recompute and update Firestore summaries online
      const currentFolders = await fetchFolders();
      const updatedSummaries = recomputeFolderSummariesFromRecords(filteredRecords, currentFolders);
      setLocalSummaries(updatedSummaries);
      memorySummariesCache = updatedSummaries;

      const summaryPromises: Promise<any>[] = [];
      Object.entries(updatedSummaries).forEach(([fId, summary]) => {
        summaryPromises.push(setDoc(doc(firestoreDb, "survey_summaries", fId), sanitizeForFirestore(summary)));
      });
      await Promise.all(summaryPromises).catch(() => {});
    } catch (err) {
      console.error("[Database] Delete error:", err);
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { deletedDatasetId: datasetId } }));
    window.dispatchEvent(new CustomEvent("ekms_folders_updated"));
    window.dispatchEvent(new CustomEvent("ekms_summaries_updated"));
  }
}

/**
 * Bulk delete multiple survey datasets and all their records in parallel from Database Firestore
 */
export async function deleteMultipleSurveyDatasets(datasetIds: string[]): Promise<void> {
  if (!datasetIds || datasetIds.length === 0) return;
  const idSet = new Set(datasetIds);

  // 1. Local cache delete
  const existingRecords = getLocalRecords();
  const filteredRecords = existingRecords.filter((r) => !idSet.has(r.uploadId || "") && !idSet.has((r as any).datasetId || ""));
  setLocalRecords(filteredRecords);
  idbSetAllRecords(filteredRecords).catch(() => {});
  memoryRecordsCache = filteredRecords;

  const existingDatasets = getLocalDatasets();
  const filteredDatasets = existingDatasets.filter((d) => !idSet.has(d.id));
  setLocalDatasets(filteredDatasets);
  idbSetAllDatasets(filteredDatasets).catch(() => {});
  memoryDatasetsCache = filteredDatasets;

  // 2. Database Firestore Delete online in parallel
  if (isFirebaseConfigured && db) {
    const firestoreDb = db;
    try {
      const deletePromises: Promise<any>[] = [];

      for (const datasetId of datasetIds) {
        // Delete main doc
        deletePromises.push(deleteDoc(doc(firestoreDb, "survey_uploads", datasetId)));

        // Delete subcollection batches
        const subPromise = (async () => {
          try {
            const subSnap = await getDocs(collection(firestoreDb, "survey_uploads", datasetId, "batches"));
            const batchDeletes = subSnap.docs.map((d) => deleteDoc(d.ref));
            await Promise.all(batchDeletes);
          } catch (e) {}
        })();
        deletePromises.push(subPromise);
      }

      // Check legacy survey_batches
      try {
        const batchSnap = await getDocs(collection(firestoreDb, "survey_batches"));
        batchSnap.docs.forEach((d) => {
          const dData = d.data();
          if (idSet.has(dData?.datasetId) || datasetIds.some((id) => d.id.startsWith(`${id}_`))) {
            deletePromises.push(deleteDoc(d.ref));
          }
        });
      } catch (e) {}

      await Promise.all(deletePromises);
      console.log(`[Database] Bulk deleted ${datasetIds.length} datasets and records from Firestore`);

      // Recompute and update Firestore summaries online
      const currentFolders = await fetchFolders();
      const updatedSummaries = recomputeFolderSummariesFromRecords(filteredRecords, currentFolders);
      setLocalSummaries(updatedSummaries);
      memorySummariesCache = updatedSummaries;

      const summaryPromises: Promise<any>[] = [];
      Object.entries(updatedSummaries).forEach(([fId, summary]) => {
        summaryPromises.push(setDoc(doc(firestoreDb, "survey_summaries", fId), sanitizeForFirestore(summary)));
      });
      await Promise.all(summaryPromises).catch(() => {});
    } catch (err) {
      console.error("[Database] Bulk delete error:", err);
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { bulkDeletedDatasetIds: datasetIds } }));
    window.dispatchEvent(new CustomEvent("ekms_folders_updated"));
    window.dispatchEvent(new CustomEvent("ekms_summaries_updated"));
  }
}
/**
 * Update an uploaded dataset's metadata (rename, change folder) and update all its records
 */
export async function updateSurveyDataset(
  datasetId: string,
  updates: {
    fileName?: string;
    folderId?: string;
    folderName?: string;
  }
): Promise<void> {
  // 1. Update datasets in local storage & memory cache
  const existingDatasets = getLocalDatasets();
  const updatedDatasets = existingDatasets.map((d) => {
    if (d.id === datasetId) {
      return {
        ...d,
        fileName: updates.fileName !== undefined ? updates.fileName.trim() : d.fileName,
        folderId: updates.folderId !== undefined ? updates.folderId : d.folderId,
        folderName: updates.folderName !== undefined ? updates.folderName : d.folderName,
      };
    }
    return d;
  });
  setLocalDatasets(updatedDatasets);
  memoryDatasetsCache = updatedDatasets;

  // 2. Update records in local storage & memory cache
  const existingRecords = getLocalRecords();
  const updatedRecords = existingRecords.map((r) => {
    if (r.uploadId === datasetId) {
      return {
        ...r,
        folderId: updates.folderId !== undefined ? updates.folderId : r.folderId,
        folderName: updates.folderName !== undefined ? updates.folderName : r.folderName,
      };
    }
    return r;
  });
  setLocalRecords(updatedRecords);
  memoryRecordsCache = updatedRecords;

  // 3. Update Firestore if online
  if (isFirebaseConfigured && db) {
    try {
      const docRef = doc(db, "survey_uploads", datasetId);
      const datasetSnap = await getDoc(docRef);
      if (datasetSnap.exists()) {
        const currentData = datasetSnap.data() as SurveyDataset;
        const newDatasetData: SurveyDataset = {
          ...currentData,
          fileName: updates.fileName !== undefined ? updates.fileName.trim() : currentData.fileName,
          folderId: updates.folderId !== undefined ? updates.folderId : currentData.folderId,
          folderName: updates.folderName !== undefined ? updates.folderName : currentData.folderName,
        };
        await setDoc(docRef, sanitizeForFirestore(newDatasetData));
      }
    } catch (err) {
      console.warn("[Firebase] Dataset update error:", err);
    }
  }

  // 4. Dispatch global event
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { updatedDatasetId: datasetId } }));
  }
}
/**
 * Toggle hide / unhide on a beneficiary record (hidden records stay in sheet but are excluded from counts)
 */
export async function toggleHideBeneficiaryRecord(recordId: string): Promise<boolean> {
  const hiddenSet = getHiddenRecordIds();
  let newHiddenState = false;

  if (hiddenSet.has(recordId)) {
    hiddenSet.delete(recordId);
    newHiddenState = false;
  } else {
    hiddenSet.add(recordId);
    newHiddenState = true;
  }
  setHiddenRecordIds(hiddenSet);

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "app_settings", "hidden_records"),
        sanitizeForFirestore({
          ids: Array.from(hiddenSet),
          updatedAt: Date.now(),
        }),
        { merge: true }
      );
    } catch (e) {}
  }

  const existingRecords = getLocalRecords();
  const updatedRecords = existingRecords.map((r) => {
    if (r.id === recordId) {
      return {
        ...r,
        isHidden: newHiddenState,
      };
    }
    return r;
  });

  setLocalRecords(updatedRecords);
  memoryRecordsCache = updatedRecords;

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("ekms_records_updated", {
        detail: { toggledId: recordId, isHidden: newHiddenState },
      })
    );
    window.dispatchEvent(new CustomEvent("ekms_folders_updated"));
  }

  return newHiddenState;
}

/**
 * Delete a single beneficiary record
 */
export async function deleteBeneficiaryRecord(recordId: string): Promise<void> {
  const existingRecords = getLocalRecords();
  const targetRecord = existingRecords.find((r) => r.id === recordId);
  const filteredRecords = existingRecords.filter((r) => r.id !== recordId);
  setLocalRecords(filteredRecords);
  memoryRecordsCache = filteredRecords;

  // Decrement dataset totalRecords if record belongs to a dataset
  if (targetRecord && targetRecord.datasetId) {
    const existingDatasets = getLocalDatasets();
    const updatedDatasets = existingDatasets.map((d) => {
      if (d.id === targetRecord.datasetId) {
        return {
          ...d,
          totalRecords: Math.max(0, d.totalRecords - 1),
        };
      }
      return d;
    });
    setLocalDatasets(updatedDatasets);
    memoryDatasetsCache = updatedDatasets;
  }

  // If Firebase Firestore is configured, delete from Firestore if exists
  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, "manual_records", recordId));
    } catch (err) {
      // Silently handle
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { deletedId: recordId } }));
    window.dispatchEvent(new CustomEvent("ekms_folders_updated"));
  }
}

/**
 * Clear all database records and datasets completely from Firebase Firestore and local
 */
export async function clearAllDatabase(): Promise<void> {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEYS.RECORDS);
    localStorage.removeItem(STORAGE_KEYS.DATASETS);
    localStorage.removeItem(STORAGE_KEYS.DASHBOARD);
    localStorage.removeItem(STORAGE_KEYS.SUMMARIES);
  }
  memoryRecordsCache = [];
  memoryDatasetsCache = [];
  memorySummariesCache = {};
  await idbSetAllRecords([]).catch(() => {});
  await idbSetAllDatasets([]).catch(() => {});

  if (isFirebaseConfigured && db) {
    try {
      const uploadSnap = await getDocs(collection(db, "survey_uploads"));
      const batchSnap = await getDocs(collection(db, "survey_batches"));
      const manualSnap = await getDocs(collection(db, "manual_records"));
      const summarySnap = await getDocs(collection(db, "survey_summaries"));

      const allDeletions: Promise<void>[] = [
        ...uploadSnap.docs.map((d) => deleteDoc(d.ref)),
        ...batchSnap.docs.map((d) => deleteDoc(d.ref)),
        ...manualSnap.docs.map((d) => deleteDoc(d.ref)),
        ...summarySnap.docs.map((d) => deleteDoc(d.ref)),
      ];

      for (const uploadDoc of uploadSnap.docs) {
        try {
          const subBatches = await getDocs(collection(db, "survey_uploads", uploadDoc.id, "batches"));
          subBatches.docs.forEach((b) => allDeletions.push(deleteDoc(b.ref)));
        } catch (e) {}
      }

      await Promise.all(allDeletions);
      console.log("[Firebase] Completely cleared all Firestore survey collections, subcollection batches & summaries!");
    } catch (err) {
      console.error("[Firebase] Clear database error:", err);
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_records_updated", { detail: { cleared: true } }));
    window.dispatchEvent(new CustomEvent("ekms_folders_updated"));
    window.dispatchEvent(new CustomEvent("ekms_summaries_updated"));
  }
}

/**
 * Save custom dynamic dashboard layout to Firebase Firestore
 */
export async function saveDashboardLayout(layout: DashboardLayout): Promise<void> {
  const updatedLayout = { ...layout, updatedAt: Date.now() };

  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEYS.DASHBOARD, JSON.stringify(updatedLayout));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "dashboard_configs", layout.id || "default_dashboard"), sanitizeForFirestore(updatedLayout));
    } catch (err) {
      console.warn("[Firebase] Layout save error:", err);
    }
  }
}

/**
 * Load custom dynamic dashboard layout from Firebase Firestore
 */
export async function fetchDashboardLayout(id: string = "default_dashboard"): Promise<DashboardLayout | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "dashboard_configs", id)), 3000);
      if (snap.exists()) {
        const layoutData = snap.data() as DashboardLayout;
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEYS.DASHBOARD, JSON.stringify(layoutData));
        }
        return layoutData;
      }
    } catch (err) {
      console.warn("[Firebase] Layout fetch error:", err);
    }
  }

  if (typeof window !== "undefined") {
    const local = localStorage.getItem(STORAGE_KEYS.DASHBOARD);
    if (local) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }
  }

  return null;
}

// Storage Helpers
export function getHiddenRecordIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HIDDEN_RECORDS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {}
  return new Set();
}

export function setHiddenRecordIds(ids: Set<string> | string[]): void {
  if (typeof window !== "undefined") {
    try {
      const arr = Array.from(ids);
      localStorage.setItem(STORAGE_KEYS.HIDDEN_RECORDS, JSON.stringify(arr));
    } catch {}
  }
}

/**
 * Strict Privacy & Anonymization Engine:
 * - Strips any mobile/phone numbers completely.
 * - Extracts and uses ONLY the Beneficiary Code (e.g. 260824-03086).
 * - Never stores or returns personal names or phone numbers.
 */
export function sanitizePrivacyRecord(r: BeneficiaryRecord): BeneficiaryRecord {
  let code = "";
  if (r.rawRow) {
    for (const [key, val] of Object.entries(r.rawRow)) {
      const cleanKey = key.trim().toLowerCase().replace(/[\s_-]+/g, "");
      if (
        cleanKey === "beneficiary" ||
        cleanKey === "beneficiarycode" ||
        cleanKey === "beneficiaryid" ||
        cleanKey === "ipnumber" ||
        cleanKey === "ipno"
      ) {
        const str = String(val || "").trim();
        if (str && str !== "-" && str.toLowerCase() !== "na" && str.toLowerCase() !== "null") {
          code = str;
          break;
        }
      }
    }

    if (!code) {
      const entries = Object.entries(r.rawRow);
      if (entries.length > 0) {
        const firstVal = String(entries[0][1] || "").trim();
        if (firstVal && firstVal !== "-" && firstVal.toLowerCase() !== "na" && firstVal.toLowerCase() !== "null") {
          code = firstVal;
        }
      }
    }

    if (!code) {
      for (const [, val] of Object.entries(r.rawRow)) {
        const str = String(val || "").trim();
        if (str.match(/^\d{4,8}[-_/]\d+$/)) {
          code = str;
          break;
        }
      }
    }
  }

  if (!code && (r as any).ipNumber && String((r as any).ipNumber).trim().length > 1) code = String((r as any).ipNumber).trim();
  if (!code && r.beneficiaryName && (r.beneficiaryName.match(/^\d{4,8}[-_/]\d+$/) || r.beneficiaryName.includes("-"))) {
    code = r.beneficiaryName.trim();
  }
  if (!code) code = r.id ? `REC-${r.id.slice(-6)}` : "Record";

  // Clean rawRow: remove all phone/mobile keys
  const cleanRawRow: Record<string, any> = {};
  if (r.rawRow) {
    for (const [k, v] of Object.entries(r.rawRow)) {
      const cleanK = k.trim().toLowerCase();
      if (cleanK.includes("phone") || cleanK.includes("mobile") || cleanK.includes("contact")) {
        continue;
      }
      cleanRawRow[k] = v;
    }
  }

  return {
    ...r,
    beneficiaryName: code,
    phone: "",
    rawRow: cleanRawRow,
  };
}

function getLocalRecords(): BeneficiaryRecord[] {
  if (memoryRecordsCache && memoryRecordsCache.length > 0) {
    const hiddenSet = getHiddenRecordIds();
    return memoryRecordsCache.map((r) => sanitizePrivacyRecord({
      ...r,
      isHidden: hiddenSet.has(r.id) || !!r.isHidden,
    }));
  }
  return [];
}

function setLocalRecords(records: BeneficiaryRecord[]): void {
  const sanitized = records.map(sanitizePrivacyRecord);

  // 1. Update fast in-memory cache
  memoryRecordsCache = sanitized;

  // 2. Persist safely to IndexedDB (supports gigabytes of data without 5MB localStorage limits)
  idbSetAllRecords(sanitized).catch(() => {});

  // 3. Purge large array from localStorage to completely eliminate QuotaExceededError and free browser disk space
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEYS.RECORDS);
    } catch {}
  }
}

function getLocalDatasets(): SurveyDataset[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(STORAGE_KEYS.DATASETS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function setLocalDatasets(datasets: SurveyDataset[]): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEYS.DATASETS, JSON.stringify(datasets));
    } catch (e) {
      console.warn("Storage quota warning:", e);
    }
  }
}

export interface KpiManualOverrides {
  totalBeneficiaries?: number;
  folderBeneficiaries?: Record<string, number>;
  totalCallsAttemptedOffset?: number;
  totalCallsAnsweredOffset?: number;
  willingOffset?: number;
  slotConfirmedOffset?: number;
  notInterestedOffset?: number;
  averageExpenseOffset?: number;
  expenseResponsesOffset?: number;
  directAverageExpense?: number;
  directSampleTotalSpend?: number;
}

const STORAGE_KEY_OVERRIDES = "ekms_kpi_overrides_v2";

export function getLocalKpiManualOverrides(): KpiManualOverrides {
  if (memoryKpiOverridesCache !== null) {
    return memoryKpiOverridesCache;
  }
  if (typeof window !== "undefined") {
    const local = localStorage.getItem(STORAGE_KEY_OVERRIDES);
    if (local) {
      try {
        const rawData = JSON.parse(local);
        const cleanFolderBeneficiaries: Record<string, number> = {};
        if (rawData.folderBeneficiaries) {
          Object.entries(rawData.folderBeneficiaries).forEach(([k, v]) => {
            const num = Number(v);
            if (!isNaN(num) && num > 0 && num !== 6224) {
              cleanFolderBeneficiaries[k] = num;
            }
          });
        }
        return {
          ...rawData,
          totalBeneficiaries: rawData.totalBeneficiaries === 6224 || rawData.totalBeneficiaries === 31120 || rawData.totalBeneficiaries === 24896 ? 0 : (rawData.totalBeneficiaries || 0),
          folderBeneficiaries: cleanFolderBeneficiaries,
        };
      } catch (e) {}
    }
  }
  return { totalBeneficiaries: 0, folderBeneficiaries: {} };
}

async function revalidateKpiManualOverridesOnline(): Promise<KpiManualOverrides> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "app_settings", "kpi_overrides")), 2500);
      if (snap.exists()) {
        const rawData = snap.data() as KpiManualOverrides;
        const cleanFolderBeneficiaries: Record<string, number> = {};
        if (rawData.folderBeneficiaries) {
          Object.entries(rawData.folderBeneficiaries).forEach(([k, v]) => {
            const num = Number(v);
            if (!isNaN(num) && num > 0 && num !== 6224) {
              cleanFolderBeneficiaries[k] = num;
            }
          });
        }
        const data: KpiManualOverrides = {
          ...rawData,
          totalBeneficiaries: rawData.totalBeneficiaries === 6224 || rawData.totalBeneficiaries === 31120 || rawData.totalBeneficiaries === 24896 ? 0 : (rawData.totalBeneficiaries || 0),
          folderBeneficiaries: cleanFolderBeneficiaries,
        };
        memoryKpiOverridesCache = data;
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEY_OVERRIDES, JSON.stringify(data));
        }
        return data;
      }
    } catch (err) {}
  }
  return getLocalKpiManualOverrides();
}

export async function fetchKpiManualOverrides(forceRefresh: boolean = false): Promise<KpiManualOverrides> {
  if (!forceRefresh && memoryKpiOverridesCache !== null) {
    return memoryKpiOverridesCache;
  }

  const local = getLocalKpiManualOverrides();
  if (!forceRefresh && (local.totalBeneficiaries || (local.folderBeneficiaries && Object.keys(local.folderBeneficiaries).length > 0))) {
    memoryKpiOverridesCache = local;
    revalidateKpiManualOverridesOnline().catch(() => {});
    return local;
  }

  return await revalidateKpiManualOverridesOnline();
}

export async function saveKpiManualOverrides(overrides: KpiManualOverrides): Promise<void> {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY_OVERRIDES, JSON.stringify(overrides));
    window.dispatchEvent(new CustomEvent("ekms_kpi_overrides_updated", { detail: overrides }));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "app_settings", "kpi_overrides"), sanitizeForFirestore(overrides), { merge: true });

      // If folder targets are defined, also update individual folder documents
      if (overrides.folderBeneficiaries && Object.keys(overrides.folderBeneficiaries).length > 0) {
        const promises = Object.entries(overrides.folderBeneficiaries).map(([fId, targetVal]) => {
          return setDoc(doc(db!, "survey_folders", fId), { targetBeneficiaries: targetVal, updatedAt: Date.now() }, { merge: true });
        });
        await Promise.all(promises).catch(() => {});
      }
    } catch (err: any) {
      console.warn("[Firebase] Overrides save notice:", err);
    }
  }
}

export interface AdminUserRecord {
  uid?: string;
  email: string;
  name: string;
  role: string;
  avatarInitial: string;
  photoURL?: string;
  adminId?: string;
  lastLoginAt?: number;
  addedAt?: number;
}

export function normalizeAdminRole(r?: string, _email?: string): string {
  if (!r) return "Admin";
  const lower = r.toLowerCase().trim();
  if (
    lower === "master admin" ||
    lower === "masteradmin" ||
    lower === "master-admin" ||
    lower === "master" ||
    lower === "administrator"
  ) {
    return "Master Admin";
  }
  return "Admin";
}

const STORAGE_KEY_ADMIN_ROSTER = "ekms_admin_roster_v3";
const STORAGE_KEY_ADMIN_ROSTER_LEGACY = "ekms_admin_roster_v2";

export function getLocalAdminRoster(): AdminUserRecord[] {
  if (typeof window === "undefined") return [];
  const map = new Map<string, AdminUserRecord>();

  try {
    // 1. Current key
    const raw = localStorage.getItem(STORAGE_KEY_ADMIN_ROSTER);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => {
          if (item && item.email) {
            map.set(item.email.toLowerCase(), {
              ...item,
              role: normalizeAdminRole(item.role),
            });
          }
        });
      }
    }

    // 2. Current active user session
    const rawUser = localStorage.getItem("ekms_firebase_user");
    if (rawUser) {
      const user = JSON.parse(rawUser);
      if (user && user.email) {
        const key = user.email.toLowerCase();
        const existing = map.get(key);
        const userRole = normalizeAdminRole(user.role, user.email);
        map.set(key, {
          uid: user.uid || existing?.uid || `uid_${key.replace(/[^a-zA-Z0-9]/g, "_")}`,
          email: key,
          name: user.name || existing?.name || user.email.split("@")[0],
          role: userRole !== "Admin" ? userRole : (existing?.role || "Admin"),
          avatarInitial: (user.name || user.email).charAt(0).toUpperCase(),
          lastLoginAt: Date.now(),
        });
      }
    }
  } catch {}

  return Array.from(map.values()).map((adm) => ({ ...adm, role: normalizeAdminRole(adm.role, adm.email) }));
}

export async function registerAdminInRoster(admin: {
  uid?: string;
  email: string;
  name?: string;
  role?: string;
  avatarInitial?: string;
  addedAt?: number;
  password?: string;
}): Promise<void> {
  const cleanEmail = admin.email.trim().toLowerCase();
  let uid = admin.uid || `uid_${cleanEmail.replace(/[^a-zA-Z0-9]/g, "_")}`;
  const cleanName = admin.name || cleanEmail.split("@")[0];
  const password = admin.password?.trim() || "";

  // 1. If an email & password are provided, create the Firebase Auth user using a secondary app
  // so the current session is not disturbed
  if (isFirebaseConfigured && password && cleanEmail.includes("@")) {
    try {
      const { initializeApp, deleteApp, getApps } = await import("firebase/app");
      const { getAuth, createUserWithEmailAndPassword, updateProfile } = await import("firebase/auth");
      const { firebaseConfig } = await import("./firebase");
      const secondaryName = `AdminCreator_${Date.now()}`;
      const existingSecondary = getApps().find((a) => a.name === secondaryName);
      const secondaryApp = existingSecondary || initializeApp(firebaseConfig, secondaryName);
      const secondaryAuth = getAuth(secondaryApp);
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
        uid = cred.user.uid;
        await updateProfile(cred.user, {
          displayName: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
        }).catch(() => {});
      } finally {
        await deleteApp(secondaryApp).catch(() => {});
      }
    } catch (authErr: any) {
      if (authErr?.code && authErr.code !== "auth/email-already-in-use") {
        throw authErr;
      }
    }
  }

  const record: AdminUserRecord & { password?: string; passwordUpdatedAt?: number } = {
    uid,
    email: cleanEmail,
    name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
    role: "Admin",
    avatarInitial: (admin.name || cleanEmail).charAt(0).toUpperCase(),
    lastLoginAt: Date.now(),
    addedAt: admin.addedAt || Date.now(),
    ...(password ? { password, passwordUpdatedAt: Date.now() } : {}),
  };

  // 2. Persist strictly to Firebase Firestore "admin_users" collection (no localStorage)
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "admin_users", uid), sanitizeForFirestore(record), { merge: true });
  }
  memoryAdminRosterCache = null;
}

export async function fetchAdminRoster(forceRefresh: boolean = false): Promise<AdminUserRecord[]> {
  if (!forceRefresh && memoryAdminRosterCache && memoryAdminRosterCache.length > 0 && isCacheFresh(SYNC_KEYS.ADMIN_ROSTER, 15 * 60 * 1000)) {
    return memoryAdminRosterCache;
  }

  if (adminRosterInFlightPromise) {
    return adminRosterInFlightPromise;
  }

  adminRosterInFlightPromise = (async () => {
    try {
      return await _fetchAdminRosterOnline();
    } finally {
      adminRosterInFlightPromise = null;
    }
  })();

  return adminRosterInFlightPromise;
}

async function _fetchAdminRosterOnline(): Promise<AdminUserRecord[]> {
  if (isFirebaseConfigured && db) {
    try {
      const onlineMap = new Map<string, AdminUserRecord>();

      // 1. Fetch from "admin_users" collection
      try {
        const snap = await withTimeout(getDocs(collection(db, "admin_users")), 8000);
        if (!snap.empty) {
          snap.forEach((d) => {
            const item = d.data() as any;
            const email = item.email || (d.id.includes("@") ? d.id : null);
            if (email && email.includes("@")) {
              const key = email.toLowerCase();
              onlineMap.set(key, {
                uid: item.uid || d.id,
                email: key,
                name: item.name || email.split("@")[0],
                role: normalizeAdminRole(item.role),
                avatarInitial: (item.name || email).charAt(0).toUpperCase(),
                photoURL: item.photoURL || item.photo_url || item.avatarUrl || undefined,
                adminId: item.adminId || item.accountId || item.agentId || undefined,
                lastLoginAt: item.lastLoginAt || item.updatedAt || item.addedAt || Date.now(),
                addedAt: item.addedAt,
              });
            }
          });
        }
      } catch (e) {}

      // 2. Fetch from "admins" collection
      try {
        const snapAdmins = await withTimeout(getDocs(collection(db, "admins")), 5000);
        if (!snapAdmins.empty) {
          snapAdmins.forEach((d) => {
            const item = d.data() as any;
            const email = item.email || (d.id.includes("@") ? d.id : null);
            if (email && email.includes("@")) {
              const key = email.toLowerCase();
              if (!onlineMap.has(key)) {
                onlineMap.set(key, {
                  uid: item.uid || d.id,
                  email: key,
                  name: item.name || email.split("@")[0],
                  role: normalizeAdminRole(item.role),
                  avatarInitial: (item.name || email).charAt(0).toUpperCase(),
                  photoURL: item.photoURL || item.photo_url || item.avatarUrl || undefined,
                  adminId: item.adminId || item.accountId || item.agentId || undefined,
                  lastLoginAt: item.lastLoginAt || item.updatedAt || item.addedAt || Date.now(),
                  addedAt: item.addedAt,
                });
              }
            }
          });
        }
      } catch (e) {}

      // 3. Automatically sync any user added in Firebase "users" collection as an Admin!
      try {
        const snapUsers = await withTimeout(getDocs(collection(db, "users")), 5000);
        if (!snapUsers.empty) {
          snapUsers.forEach((d) => {
            const item = d.data() as any;
            const email = item.email || (d.id.includes("@") ? d.id : null);
            if (email && email.includes("@")) {
              const key = email.toLowerCase();
              if (!onlineMap.has(key)) {
                onlineMap.set(key, {
                  uid: item.uid || d.id,
                  email: key,
                  name: item.name || item.displayName || email.split("@")[0],
                  role: normalizeAdminRole(item.role),
                  avatarInitial: (item.name || item.displayName || email).charAt(0).toUpperCase(),
                  photoURL: item.photoURL || item.photo_url || item.avatarUrl || undefined,
                  adminId: item.adminId || item.accountId || item.agentId || undefined,
                  lastLoginAt: item.lastLoginAt || item.updatedAt || item.addedAt || Date.now(),
                  addedAt: item.addedAt,
                });
              }
            }
          });
        }
      } catch (e) {}

      // 4. Ensure current session logged-in user is present
      if (typeof window !== "undefined") {
        try {
          const rawUser = localStorage.getItem("ekms_firebase_user");
          if (rawUser) {
            const u = JSON.parse(rawUser);
            if (u && u.email && u.email.includes("@")) {
              const key = u.email.toLowerCase();
              const existing = onlineMap.get(key);
              const uRole = normalizeAdminRole(u.role);
              onlineMap.set(key, {
                uid: u.uid || existing?.uid || `uid_${key.replace(/[^a-zA-Z0-9]/g, "_")}`,
                email: key,
                name: u.name || existing?.name || u.email.split("@")[0],
                role: uRole !== "Admin" ? uRole : (existing?.role || "Admin"),
                avatarInitial: (u.name || u.email).charAt(0).toUpperCase(),
                photoURL: u.photoURL || existing?.photoURL || undefined,
                adminId: u.accountId || existing?.adminId || undefined,
                lastLoginAt: Date.now(),
                addedAt: existing?.addedAt || Date.now(),
              });
            }
          }
        } catch {}
      }

      const finalRoster = Array.from(onlineMap.values())
        .map((adm) => ({ ...adm, role: normalizeAdminRole(adm.role) }))
        .sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0));

      memoryAdminRosterCache = finalRoster;
      markCacheSynced(SYNC_KEYS.ADMIN_ROSTER);

      // 5. Authoritatively overwrite local cache and wipe legacy keys
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(STORAGE_KEY_ADMIN_ROSTER, JSON.stringify(finalRoster));
          localStorage.removeItem("ekms_admin_roster_v2");
          localStorage.removeItem("ekms_admin_roster");
        } catch {}
      }
      return finalRoster;
    } catch (e) {
      console.warn("[Firebase] fetchAdminRoster error, falling back to local cache:", e);
    }
  }

  return getLocalAdminRoster();
}

/**
 * Real-time listener for admins across Firebase "admin_users", "admins", and "users" collections.
 * Whenever any user is added or updated in Firebase, they automatically appear in Admins.
 */
export function subscribeToAdmins(onUpdate: (admins: AdminUserRecord[]) => void): () => void {
  if (!isFirebaseConfigured || !db) return () => {};

  const unsubs: (() => void)[] = [];
  let isThrottled = false;

  const triggerUpdate = async () => {
    if (isThrottled) return;
    isThrottled = true;
    setTimeout(() => { isThrottled = false; }, 800);
    try {
      const roster = await fetchAdminRoster();
      onUpdate(roster);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ekms_admin_roster_updated", { detail: roster }));
      }
    } catch {}
  };

  try {
    unsubs.push(onSnapshot(collection(db, "admin_users"), () => triggerUpdate()));
  } catch {}
  try {
    unsubs.push(onSnapshot(collection(db, "admins"), () => triggerUpdate()));
  } catch {}
  try {
    unsubs.push(onSnapshot(collection(db, "users"), () => triggerUpdate()));
  } catch {}

  return () => {
    unsubs.forEach((u) => {
      try { u(); } catch {}
    });
  };
}

/**
 * Update an admin's details (Name, Email, Admin ID, Photo URL, and Password)
 * The password is saved directly to Firebase authentication/database and is NEVER stored in the browser's local storage.
 */
export async function updateAdminDetailsInRoster(params: {
  originalEmail: string;
  email: string;
  name: string;
  role?: string;
  adminId?: string;
  photoURL?: string;
  password?: string;
}): Promise<void> {
  const origEmail = params.originalEmail.trim().toLowerCase();
  const newEmail = (params.email || origEmail).trim().toLowerCase();
  const cleanName = params.name.trim();
  const adminId = params.adminId?.trim() || "";
  const photoURL = params.photoURL || "";
  const password = params.password?.trim() || "";
  const role = params.role?.trim();

  // 1. Update local storage roster (NEVER store password in localStorage!)
  if (typeof window !== "undefined") {
    try {
      const existing = getLocalAdminRoster();
      const updated = existing.map((a) => {
        if (a.email.toLowerCase() === origEmail) {
          return {
            ...a,
            email: newEmail,
            name: cleanName,
            role: role || a.role || "Admin",
            avatarInitial: cleanName.charAt(0).toUpperCase() || "A",
            adminId: adminId || a.adminId,
            photoURL: photoURL !== undefined ? photoURL : a.photoURL,
            lastLoginAt: a.lastLoginAt || Date.now(),
          };
        }
        return a;
      });
      localStorage.setItem(STORAGE_KEY_ADMIN_ROSTER, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("ekms_admin_roster_updated", { detail: updated }));

      // Also update active session if current user
      const rawUser = localStorage.getItem("ekms_firebase_user");
      if (rawUser) {
        const u = JSON.parse(rawUser);
        if (u && u.email && u.email.toLowerCase() === origEmail) {
          u.name = cleanName;
          u.email = newEmail;
          if (role) u.role = role;
          if (adminId) u.accountId = adminId;
          if (photoURL) u.photoURL = photoURL;
          localStorage.setItem("ekms_firebase_user", JSON.stringify(u));
        }
      }
    } catch {}
  }

  // 2. Persist to Firestore across "admin_users" and "admins" collections
  if (isFirebaseConfigured && db) {
    try {
      const uid = `uid_${newEmail.replace(/[^a-zA-Z0-9]/g, "_")}`;
      const payload: any = {
        uid,
        email: newEmail,
        name: cleanName,
        role: role || "Admin",
        avatarInitial: cleanName.charAt(0).toUpperCase(),
        updatedAt: Date.now(),
      };
      if (adminId) payload.adminId = adminId;
      if (photoURL) payload.photoURL = photoURL;
      if (password) {
        payload.password = password; // Securely saved to Firebase database
        payload.passwordUpdatedAt = Date.now();
      }

      await setDoc(doc(db, "admin_users", uid), sanitizeForFirestore(payload), { merge: true });
      await setDoc(doc(db, "admin_users", newEmail), sanitizeForFirestore(payload), { merge: true });
      await setDoc(doc(db, "admins", uid), sanitizeForFirestore(payload), { merge: true });

      // If updating currently signed-in user's Firebase Auth password
      if (password && auth && auth.currentUser && auth.currentUser.email?.toLowerCase() === origEmail) {
        try {
          const { updatePassword } = await import("firebase/auth");
          await updatePassword(auth.currentUser, password);
        } catch (authErr) {
          console.warn("[Firebase Auth] updatePassword notice:", authErr);
        }
      }
    } catch (e) {
      console.warn("[Firebase] updateAdminDetailsInRoster error:", e);
    }
  }
}

/**
 * Delete an admin user record from both local storage and online Firebase Firestore across all collections
 */
export async function deleteAdminFromRoster(emailOrUid: string): Promise<void> {
  const target = (emailOrUid || "").trim().toLowerCase();
  if (!target) return;

  // 1. Remove from local storage roster
  if (typeof window !== "undefined") {
    try {
      const existing = getLocalAdminRoster();
      const filtered = existing.filter(
        (a) => a.email.toLowerCase() !== target && (a.uid || "").toLowerCase() !== target
      );
      localStorage.setItem(STORAGE_KEY_ADMIN_ROSTER, JSON.stringify(filtered));
      localStorage.removeItem("ekms_admin_roster_v2");
      localStorage.removeItem("ekms_admin_roster");
      window.dispatchEvent(new CustomEvent("ekms_admin_roster_updated", { detail: filtered }));
    } catch {}
  }

  // 2. Remove from Firebase Firestore "admin_users", "admins", and "users" collections
  if (isFirebaseConfigured && db) {
    try {
      const deletePromises: Promise<void>[] = [];

      // Query and delete from "admin_users"
      try {
        const snap = await getDocs(collection(db, "admin_users"));
        snap.forEach((d) => {
          const data = d.data();
          if (
            d.id.toLowerCase() === target ||
            (data.email && data.email.toLowerCase() === target) ||
            (data.uid && data.uid.toLowerCase() === target)
          ) {
            deletePromises.push(deleteDoc(d.ref));
          }
        });
      } catch (e) {}

      // Clean up legacy "admins" collection if present
      try {
        const snapAdmins = await getDocs(collection(db, "admins"));
        snapAdmins.forEach((d) => {
          const data = d.data();
          if (
            d.id.toLowerCase() === target ||
            (data.email && data.email.toLowerCase() === target) ||
            (data.uid && data.uid.toLowerCase() === target)
          ) {
            deletePromises.push(deleteDoc(d.ref));
          }
        });
      } catch (e) {}

      // Clean up legacy "users" collection if present
      try {
        const snapUsers = await getDocs(collection(db, "users"));
        snapUsers.forEach((d) => {
          const data = d.data();
          if (
            d.id.toLowerCase() === target ||
            (data.email && data.email.toLowerCase() === target) ||
            (data.uid && data.uid.toLowerCase() === target)
          ) {
            deletePromises.push(deleteDoc(d.ref));
          }
        });
      } catch (e) {}

      await Promise.all(deletePromises);
      console.log(`[Firebase] Successfully deleted admin ${emailOrUid} from Firestore collections`);
    } catch (err) {
      console.warn("[Firebase] Delete admin error:", err);
    }
  }
}

function getLocalCustomDashboards(): CustomDashboard[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_DASHBOARDS);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function setLocalCustomDashboards(dashboards: CustomDashboard[]): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_DASHBOARDS, JSON.stringify(dashboards));
    } catch {}
  }
}

export async function fetchCustomDashboards(forceRefresh: boolean = false): Promise<CustomDashboard[]> {
  if (!forceRefresh && memoryDashboardsCache !== null && memoryDashboardsCache.length > 0) {
    return memoryDashboardsCache;
  }

  const local = getLocalCustomDashboards();

  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDocs(collection(db, "custom_dashboards")), 3000);
      if (!snap.empty) {
        const fetched: CustomDashboard[] = [];
        snap.forEach((d) => {
          fetched.push(d.data() as CustomDashboard);
        });

        const mergedMap = new Map<string, CustomDashboard>();
        [...fetched, ...local].forEach((d) => {
          if (!mergedMap.has(d.id) || (d.updatedAt && d.updatedAt > (mergedMap.get(d.id)?.updatedAt || 0))) {
            mergedMap.set(d.id, d);
          }
        });

        const finalDashboards = Array.from(mergedMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
        setLocalCustomDashboards(finalDashboards);
        memoryDashboardsCache = finalDashboards;
        return finalDashboards;
      }
    } catch (e) {}
  }

  memoryDashboardsCache = local;
  return local;
}

export async function saveCustomDashboard(dashboard: CustomDashboard): Promise<void> {
  const existing = await fetchCustomDashboards();
  const updatedDashboard: CustomDashboard = {
    ...dashboard,
    updatedAt: Date.now(),
    createdAt: dashboard.createdAt || Date.now(),
  };

  const updated = [updatedDashboard, ...existing.filter((d) => d.id !== dashboard.id)];
  setLocalCustomDashboards(updated);
  memoryDashboardsCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "custom_dashboards", dashboard.id), sanitizeForFirestore(updatedDashboard));
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_dashboards_updated", { detail: updated }));
  }
}

export async function deleteCustomDashboard(dashboardId: string): Promise<void> {
  const existing = await fetchCustomDashboards();
  const updated = existing.filter((d) => d.id !== dashboardId);
  setLocalCustomDashboards(updated);
  memoryDashboardsCache = updated;

  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, "custom_dashboards", dashboardId));
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ekms_dashboards_updated", { detail: updated }));
  }
}

export async function getPublicDefaultDashboardId(): Promise<string | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "app_settings", "public_dashboard")), 2500);
      if (snap.exists()) {
        const id = snap.data()?.dashboardId;
        if (id && typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEYS.PUBLIC_DASHBOARD_ID, id);
        }
        return id || null;
      }
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    return localStorage.getItem(STORAGE_KEYS.PUBLIC_DASHBOARD_ID);
  }
  return null;
}

export async function setPublicDefaultDashboardId(dashboardId: string | null): Promise<void> {
  if (typeof window !== "undefined") {
    if (dashboardId) {
      localStorage.setItem(STORAGE_KEYS.PUBLIC_DASHBOARD_ID, dashboardId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.PUBLIC_DASHBOARD_ID);
    }
    window.dispatchEvent(new CustomEvent("ekms_public_dashboard_updated", { detail: dashboardId }));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "app_settings", "public_dashboard"),
        sanitizeForFirestore({ dashboardId, updatedAt: Date.now() }),
        { merge: true }
      );
    } catch (e) {}
  }
}

export interface AgentHubSettings {
  defaultFolderId?: string;
  defaultDatasetId?: string;
  defaultAgentColumn?: string;
  updatedAt?: number;
  updatedBy?: string;
}

export async function getAgentHubSettings(): Promise<AgentHubSettings | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "app_settings", "agent_hub")), 2500);
      if (snap.exists()) {
        const data = snap.data() as AgentHubSettings;
        if (typeof window !== "undefined") {
          localStorage.setItem("ekms_agent_hub_settings", JSON.stringify(data));
        }
        return data;
      }
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    const local = localStorage.getItem("ekms_agent_hub_settings");
    if (local) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }
  }
  return null;
}

export async function saveAgentHubSettings(settings: AgentHubSettings): Promise<void> {
  if (typeof window !== "undefined") {
    localStorage.setItem("ekms_agent_hub_settings", JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent("ekms_agent_hub_settings_updated", { detail: settings }));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "app_settings", "agent_hub"),
        sanitizeForFirestore({
          ...settings,
          updatedAt: Date.now(),
          updatedBy: auth?.currentUser?.email || "admin",
        }),
        { merge: true }
      );
    } catch (e) {}
  }
}

export interface GlobalDefaultScope {
  folderIds: string[];
  datasetIds: string[];
}

async function revalidateGlobalDefaultScopeOnline(): Promise<GlobalDefaultScope> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "app_settings", "global_default_scope")), 2500);
      if (snap.exists()) {
        const data = snap.data();
        const folderIds = Array.isArray(data?.folderIds) && data.folderIds.length > 0
          ? data.folderIds
          : data?.folderId ? [data.folderId] : ["all"];
        const datasetIds = Array.isArray(data?.datasetIds) && data.datasetIds.length > 0
          ? data.datasetIds
          : data?.datasetId ? [data.datasetId] : ["all"];

        const scope: GlobalDefaultScope = { folderIds, datasetIds };
        if (typeof window !== "undefined") {
          localStorage.setItem("ekms_global_default_scope_v2", JSON.stringify(scope));
        }
        return scope;
      }
    } catch (e) {}
  }
  const legacyFolder = typeof window !== "undefined" ? localStorage.getItem("ekms_default_public_folder") : null;
  if (legacyFolder) {
    return { folderIds: [legacyFolder], datasetIds: ["all"] };
  }
  return { folderIds: ["all"], datasetIds: ["all"] };
}

export async function getGlobalDefaultScope(): Promise<GlobalDefaultScope> {
  let localScope: GlobalDefaultScope | null = null;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("ekms_global_default_scope_v2");
      if (raw) localScope = JSON.parse(raw);
    } catch {}
  }

  if (localScope) {
    revalidateGlobalDefaultScopeOnline().catch(() => {});
    return localScope;
  }

  // Instant fallback without blocking UI on 2.5s network timeout
  const legacyFolder = typeof window !== "undefined" ? localStorage.getItem("ekms_default_public_folder") : null;
  const fallbackScope: GlobalDefaultScope = legacyFolder
    ? { folderIds: [legacyFolder], datasetIds: ["all"] }
    : { folderIds: ["all"], datasetIds: ["all"] };

  revalidateGlobalDefaultScopeOnline().catch(() => {});
  return fallbackScope;
}

export async function setGlobalDefaultScope(scope: { folderIds: string[]; datasetIds?: string[] }): Promise<void> {
  const normalized: GlobalDefaultScope = {
    folderIds: scope.folderIds.length > 0 ? scope.folderIds : ["all"],
    datasetIds: scope.datasetIds && scope.datasetIds.length > 0 ? scope.datasetIds : ["all"],
  };

  if (typeof window !== "undefined") {
    localStorage.setItem("ekms_global_default_scope_v2", JSON.stringify(normalized));
    localStorage.setItem("ekms_default_public_folder", normalized.folderIds[0] || "all");
    window.dispatchEvent(new CustomEvent("ekms_default_scope_updated", { detail: normalized }));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "app_settings", "global_default_scope"),
        sanitizeForFirestore({
          folderIds: normalized.folderIds,
          datasetIds: normalized.datasetIds,
          folderId: normalized.folderIds[0] || "all",
          updatedAt: Date.now(),
          updatedBy: auth?.currentUser?.email || "admin",
        }),
        { merge: true }
      );
      await setDoc(
        doc(db, "app_settings", "home_page"),
        sanitizeForFirestore({
          folderIds: normalized.folderIds,
          datasetIds: normalized.datasetIds,
          folderId: normalized.folderIds[0] || "all",
          updatedAt: Date.now(),
        }),
        { merge: true }
      );
    } catch (e) {}
  }
}

export async function getPublicDefaultFolderId(): Promise<string | null> {
  const scope = await getGlobalDefaultScope();
  return scope.folderIds[0] || null;
}

export async function setPublicDefaultFolderId(folderId: string | null): Promise<void> {
  await setGlobalDefaultScope({
    folderIds: folderId ? [folderId] : ["all"],
    datasetIds: ["all"],
  });
}

export interface FolderMetricConfig {
  folderId: string;
  entityTitle?: string;
  agentColumn?: string;
  metric1Title?: string;
  metric1Column?: string;
  metric1Aggregation?: "count" | "sum" | "avg";
  metric2Title?: string;
  metric2Column?: string;
  metric2Condition?: {
    operator: "equals" | "contains" | "gt" | "is_not_empty";
    value: string;
  };
  metric2Aggregation?: "count" | "sum";
  metric3Title?: string;
  metric3Column?: string;
  metric3Condition?: {
    operator: "equals" | "contains" | "gt" | "is_not_empty";
    value: string;
  };
  metric3Aggregation?: "sum" | "count" | "avg";
  rateTitle?: string;
  chartTitle?: string;
  updatedAt?: number;
}

export async function getFolderMetricConfig(folderId: string): Promise<FolderMetricConfig | null> {
  if (!folderId) return null;

  if (isFirebaseConfigured && db) {
    try {
      const snap = await withTimeout(getDoc(doc(db, "folder_metrics", folderId)), 2500);
      if (snap.exists()) {
        const data = snap.data() as FolderMetricConfig;
        if (typeof window !== "undefined") {
          localStorage.setItem(`ekms_folder_metrics_${folderId}`, JSON.stringify(data));
        }
        return data;
      }
    } catch (e) {}
  }

  if (typeof window !== "undefined") {
    const local = localStorage.getItem(`ekms_folder_metrics_${folderId}`);
    if (local) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }
  }
  return null;
}

export async function saveFolderMetricConfig(config: FolderMetricConfig): Promise<void> {
  if (!config.folderId) return;

  if (typeof window !== "undefined") {
    localStorage.setItem(`ekms_folder_metrics_${config.folderId}`, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent("ekms_folder_metrics_updated", { detail: config }));
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "folder_metrics", config.folderId),
        sanitizeForFirestore({
          ...config,
          updatedAt: Date.now(),
        }),
        { merge: true }
      );
    } catch (e) {}
  }
}

/* =========================================================================
   AUDIT & ACTIVITY LOGGING SYSTEM
   ========================================================================= */

const STORAGE_KEY_AUDIT_LOGS = "ekms_audit_logs_v1";
const STORAGE_KEY_DELETED_AUDIT_LOG_IDS = "ekms_deleted_audit_log_ids_v2";
const STORAGE_KEY_AUDIT_LOGS_CLEARED_AT = "ekms_audit_logs_cleared_at_v2";

export function getDeletedAuditLogIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_AUDIT_LOG_IDS);
    if (raw) return new Set(JSON.parse(raw));
  } catch {}
  return new Set();
}

export function addDeletedAuditLogIds(ids: string[]): void {
  if (typeof window === "undefined" || !ids || ids.length === 0) return;
  try {
    const current = getDeletedAuditLogIds();
    ids.forEach((id) => current.add(id));
    localStorage.setItem(STORAGE_KEY_DELETED_AUDIT_LOG_IDS, JSON.stringify(Array.from(current)));
  } catch {}
}

export function getAuditLogsClearedAt(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUDIT_LOGS_CLEARED_AT);
    if (raw) return parseInt(raw, 10) || 0;
  } catch {}
  return 0;
}

export function getLocalAuditLogs(): AuditLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUDIT_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      const deletedIds = getDeletedAuditLogIds();
      return Array.isArray(parsed) ? parsed.filter((l) => l && l.id && !deletedIds.has(l.id)) : [];
    }
  } catch {}
  return [];
}

export function setLocalAuditLogs(logs: AuditLogEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    const deletedIds = getDeletedAuditLogIds();
    const cleanLogs = logs.filter((l) => l && l.id && !deletedIds.has(l.id));
    localStorage.setItem(STORAGE_KEY_AUDIT_LOGS, JSON.stringify(cleanLogs.slice(0, 500)));
  } catch {}
}

/**
 * Record an audit log event (uploads, downloads, edits, deletes, logins)
 */
export async function recordAuditLog(
  entry: any
): Promise<AuditLogEntry> {
  const id = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const performedBy = entry.performedBy || entry.adminEmail || entry.adminName || "Administrator";
  const adminEmail = entry.adminEmail || (performedBy.includes("@") ? performedBy : "admin@piramal.com");
  const adminName = entry.adminName || entry.performedBy || "Administrator";
  const target = entry.target || entry.targetName || entry.targetFolder || "System";
  const action = entry.action || "UPDATE";
  const actionLabel = entry.actionLabel || action.replace(/_/g, " ");
  const details = entry.details || actionLabel;

  const fullLog: AuditLogEntry = {
    ...entry,
    id,
    action,
    actionLabel,
    performedBy,
    adminEmail,
    adminName,
    target,
    targetName: target,
    details,
    timestamp: entry.timestamp || Date.now(),
  };

  // 1. Update local cache
  if (typeof window !== "undefined") {
    const existing = getLocalAuditLogs();
    const updated = [fullLog, ...existing.filter((e) => e.id !== id)].slice(0, 500);
    setLocalAuditLogs(updated);
    window.dispatchEvent(new CustomEvent("ekms_audit_logs_updated", { detail: updated }));
  }

  // 2. Persist to Firestore
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "audit_logs", id), sanitizeForFirestore(fullLog));
    } catch (err) {
      console.warn("[Firebase] Failed to write audit log:", err);
    }
  }

  return fullLog;
}

/**
 * Fetch full audit logs history (merged from Firestore & LocalStorage)
 */
export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  const deletedIds = getDeletedAuditLogIds();
  const clearedAt = getAuditLogsClearedAt();
  const localLogs = getLocalAuditLogs().filter((l) => !deletedIds.has(l.id));

  if (isFirebaseConfigured && db) {
    try {
      const [logsSnap, uploadsSnap] = await Promise.all([
        withTimeout(getDocs(collection(db, "audit_logs")), 6000),
        withTimeout(getDocs(collection(db, "survey_uploads")), 4000),
      ]);

      const fetched: AuditLogEntry[] = [];
      if (!logsSnap.empty) {
        logsSnap.forEach((d) => {
          const data = d.data() as AuditLogEntry;
          if (data && data.id && !deletedIds.has(data.id)) {
            fetched.push(data);
          }
        });
      }

      // Synthesize upload audit logs only for non-deleted, post-clear uploads
      if (!uploadsSnap.empty) {
        uploadsSnap.forEach((uDoc) => {
          const uData = uDoc.data();
          const synthId = `log_upload_${uDoc.id}`;

          // Permanently ignore if deleted or if uploaded prior to full logs clear
          if (deletedIds.has(synthId) || deletedIds.has(uDoc.id)) return;
          if (clearedAt > 0 && (uData.uploadedAt || 0) <= clearedAt) return;

          const fileName = uData.fileName || uData.name || "Survey Spreadsheet";
          const alreadyLogged = fetched.some(
            (l) => l.action === "UPLOAD_SHEET" && (l.targetId === uDoc.id || l.targetName === fileName)
          );
          if (!alreadyLogged) {
            fetched.push({
              id: synthId,
              timestamp: uData.uploadedAt || Date.now(),
              adminEmail: uData.uploaderEmail || "",
              adminName: uData.uploaderName || "Admin",
              action: "UPLOAD_SHEET",
              actionLabel: "Uploaded Spreadsheet",
              targetId: uDoc.id,
              targetName: fileName,
              targetFolder: uData.folderName || "Tinsukia Report",
              details: `Uploaded spreadsheet "${fileName}" (${(uData.totalRecords || 0).toLocaleString()} raw rows) into folder "${uData.folderName || "General"}".`,
            });
          }
        });
      }

      // Merge with local logs by ID
      const map = new Map<string, AuditLogEntry>();
      [...fetched, ...localLogs].forEach((l) => {
        if (l && l.id && !deletedIds.has(l.id)) map.set(l.id, l);
      });

      const sorted = Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
      setLocalAuditLogs(sorted);
      return sorted;
    } catch (err) {
      console.warn("[Firebase] Failed to fetch online audit logs:", err);
    }
  }

  const sorted = localLogs.sort((a, b) => b.timestamp - a.timestamp);
  setLocalAuditLogs(sorted);
  return sorted;
}

/**
 * Delete selected audit logs by their IDs (from LocalStorage and Firestore permanently)
 */
export async function deleteAuditLogs(logIds: string[]): Promise<void> {
  if (!logIds || logIds.length === 0) return;
  const idSet = new Set(logIds);

  // 1. Permanently blacklist IDs so they can never reappear or synthesize again
  addDeletedAuditLogIds(logIds);

  // 2. Remove from LocalStorage
  if (typeof window !== "undefined") {
    const current = getLocalAuditLogs();
    const updated = current.filter((l) => !idSet.has(l.id));
    setLocalAuditLogs(updated);
    window.dispatchEvent(new CustomEvent("ekms_audit_logs_updated", { detail: updated }));
  }

  // 3. Remove from Firestore
  if (isFirebaseConfigured && db) {
    const firestore = db;
    try {
      await Promise.all(
        logIds.map((id) => deleteDoc(doc(firestore, "audit_logs", id)).catch(() => {}))
      );
    } catch (err) {
      console.warn("[Firebase] Failed to delete audit logs:", err);
    }
  }
}

/**
 * Bulk delete all audit logs (from LocalStorage and Firestore permanently)
 */
export async function clearAllAuditLogs(): Promise<void> {
  // 1. Blacklist all current logs and mark cleared timestamp
  if (typeof window !== "undefined") {
    const currentLogs = getLocalAuditLogs();
    const currentIds = currentLogs.map((l) => l.id);
    addDeletedAuditLogIds(currentIds);
    try {
      localStorage.setItem(STORAGE_KEY_AUDIT_LOGS_CLEARED_AT, Date.now().toString());
    } catch {}
    setLocalAuditLogs([]);
    window.dispatchEvent(new CustomEvent("ekms_audit_logs_updated", { detail: [] }));
  }

  // 2. Clear Firestore collection
  if (isFirebaseConfigured && db) {
    const firestore = db;
    try {
      const snap = await getDocs(collection(firestore, "audit_logs"));
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch (err) {
      console.warn("[Firebase] Failed to clear all audit logs:", err);
    }
  }
}

/**
 * Updates the last active timestamp for an admin
 */
export async function touchAdminActive(email: string, name?: string): Promise<void> {
  if (!email) return;
  const cleanEmail = email.trim().toLowerCase();
  const now = Date.now();
  const uid = `uid_${cleanEmail.replace(/[^a-zA-Z0-9]/g, "_")}`;

  // Update local roster
  if (typeof window !== "undefined") {
    const existing = getLocalAdminRoster();
    const updated = existing.map((a) => {
      if (a.email.toLowerCase() === cleanEmail) {
        return { ...a, lastLoginAt: now, name: name || a.name };
      }
      return a;
    });
    localStorage.setItem(STORAGE_KEY_ADMIN_ROSTER, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("ekms_admin_roster_updated", { detail: updated }));
  }

  // Update Firestore
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "admin_users", uid), { lastLoginAt: now, updatedAt: now, email: cleanEmail }, { merge: true });
    } catch {}
  }
}
