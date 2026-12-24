"use client";

import {
  pickNewerSnapshot,
  readSnapshotFromFirestore,
  saveSnapshotToFirestore,
} from "./snapshotSync";

export const DOC_GLOBAL_SYNC_META = "ekms_global_sync_meta_v1";
export const DOC_DHWANI_SYNCED_SUMMARY = "ekms_dhwani_synced_summary_v1";
export const DOC_DHWANI_REPORT_STATE = "ekms_dhwani_report_state_v1";
export const DOC_CZENTRIX_LATEST = "ekms_czentrix_latest";
export const DOC_DHWANI_CRM_LATEST = "ekms_dhwani_crm_latest";
export const DOC_CRM_CZENTRIX_CORRELATED = "ekms_crm_czentrix_correlated_v1";
export const DOC_CRM_CZENTRIX_DAILY_CACHE = "ekms_crm_czentrix_daily_cache_v1";
export const DOC_DHWANI_CRM_ARCHIVE = "ekms_dhwani_crm_reports_archive_v1";

const FIRESTORE_SAFE_BYTES = 900_000;

function jsonByteSize(obj: any): number {
  const s = JSON.stringify(obj);
  return typeof TextEncoder !== "undefined" ? new TextEncoder().encode(s).length : s.length;
}

function compactCzentrixPayload(cz: any): any {
  if (!cz || typeof cz !== "object") return cz;
  if (jsonByteSize(cz) <= FIRESTORE_SAFE_BYTES) return cz;
  const copy = { ...cz };
  if (Array.isArray(copy.historical_days) && copy.historical_days.length > 45) {
    copy.historical_days = copy.historical_days.slice(-45);
  }
  return copy;
}

function compactDhwaniCrmPayload(crm: any): any {
  if (!crm || typeof crm !== "object") return crm;
  if (jsonByteSize(crm) <= FIRESTORE_SAFE_BYTES) return crm;
  const copy = { ...crm };
  if (copy.reports && typeof copy.reports === "object") {
    const trimmedReports: Record<string, any> = {};
    for (const [k, v] of Object.entries(copy.reports as Record<string, any>)) {
      if (v && typeof v === "object") {
        const { data: _rawRows, records: _rawRecs, ...rest } = v as any;
        trimmedReports[k] = rest;
      } else {
        trimmedReports[k] = v;
      }
    }
    copy.reports = trimmedReports;
  }
  return copy;
}

function compactCorrelatedPayload(corr: any): any {
  if (!corr || typeof corr !== "object") return corr;
  if (jsonByteSize(corr) <= FIRESTORE_SAFE_BYTES) return corr;
  const copy = { ...corr };
  if (Array.isArray(copy.calls) && copy.calls.length > 900) {
    copy.calls = copy.calls.slice(0, 900);
  }
  return copy;
}

function compactDailyCachePayload(cache: any): any {
  if (!cache || typeof cache !== "object") return cache;
  if (jsonByteSize(cache) <= FIRESTORE_SAFE_BYTES) return cache;
  const copy = { ...cache, days: { ...(cache.days || {}) } };
  const sortedDays = Object.keys(copy.days).sort();
  while (sortedDays.length > 3 && jsonByteSize(copy) > FIRESTORE_SAFE_BYTES) {
    const oldest = sortedDays.shift();
    if (oldest) delete copy.days[oldest];
  }
  return copy;
}

function compactArchivePayload(arch: any): any {
  if (!arch || typeof arch !== "object") return arch;
  if (jsonByteSize(arch) <= FIRESTORE_SAFE_BYTES) return arch;
  const copy = { ...arch };
  if (Array.isArray(copy.forms) && copy.forms.length > 450) {
    copy.forms = copy.forms.slice(0, 450);
  }
  return copy;
}

/**
 * Persists ALL unified Master Sync outputs to Firebase Firestore (`app_settings/*`)
 * so mobile, laptop, and any browser immediately share the exact same synced data.
 */
export async function persistMasterSyncToFirebase(masterJson: any): Promise<void> {
  if (!masterJson || typeof window === "undefined") return;
  const syncTime = masterJson.sync_time || new Date().toISOString();
  const tasks: Promise<void>[] = [
    saveSnapshotToFirestore(DOC_GLOBAL_SYNC_META, {
      sync_time: syncTime,
      updatedAt: Date.now(),
    }),
  ];

  if (masterJson.czentrix) {
    tasks.push(saveSnapshotToFirestore(DOC_CZENTRIX_LATEST, compactCzentrixPayload(masterJson.czentrix)));
  }
  if (masterJson.dhwani_crm) {
    tasks.push(saveSnapshotToFirestore(DOC_DHWANI_CRM_LATEST, compactDhwaniCrmPayload(masterJson.dhwani_crm)));
  }
  if (masterJson.data) {
    tasks.push(saveSnapshotToFirestore(DOC_CRM_CZENTRIX_CORRELATED, compactCorrelatedPayload(masterJson.data)));
  }
  if (masterJson.archive) {
    tasks.push(saveSnapshotToFirestore(DOC_DHWANI_CRM_ARCHIVE, compactArchivePayload(masterJson.archive)));
  }
  if (masterJson.daily_cache) {
    tasks.push(saveSnapshotToFirestore(DOC_CRM_CZENTRIX_DAILY_CACHE, compactDailyCachePayload(masterJson.daily_cache)));
    // Also persist each extracted date individually so older dates never vanish when total cache > 900KB
    const daysObj = masterJson.daily_cache?.days || {};
    for (const [dStr, dayPayload] of Object.entries(daysObj)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dStr) && dayPayload) {
        tasks.push(
          saveSnapshotToFirestore(`ekms_daily_cache_${dStr}`, {
            date: dStr,
            sync_time: syncTime,
            day: dayPayload,
          })
        );
      }
    }
  }

  await Promise.allSettled(tasks);
}

export async function saveDhwaniSyncedSummaryToFirebase(summary: any): Promise<void> {
  if (!summary) return;
  await saveSnapshotToFirestore(DOC_DHWANI_SYNCED_SUMMARY, {
    ...summary,
    sync_time: new Date().toISOString(),
  });
}

export async function readDhwaniSyncedSummaryFromFirebase(): Promise<any | null> {
  return await readSnapshotFromFirestore(DOC_DHWANI_SYNCED_SUMMARY);
}

export async function saveDhwaniReportStateToFirebase(state: any): Promise<void> {
  if (!state) return;
  await saveSnapshotToFirestore(DOC_DHWANI_REPORT_STATE, {
    ...state,
    sync_time: new Date().toISOString(),
  });
}

export async function readDhwaniReportStateFromFirebase(): Promise<any | null> {
  return await readSnapshotFromFirestore(DOC_DHWANI_REPORT_STATE);
}

export async function readCorrelatedFromFirebase(localApiData: any): Promise<any> {
  const remote = await readSnapshotFromFirestore(DOC_CRM_CZENTRIX_CORRELATED);
  return pickNewerSnapshot(localApiData, remote).data;
}

export async function readArchiveFromFirebase(localApiData: any): Promise<any> {
  const remote = await readSnapshotFromFirestore(DOC_DHWANI_CRM_ARCHIVE);
  return pickNewerSnapshot(localApiData, remote).data;
}

export async function readGlobalSyncTimeFromFirebase(): Promise<string | null> {
  const meta = await readSnapshotFromFirestore(DOC_GLOBAL_SYNC_META);
  return meta?.sync_time || null;
}
