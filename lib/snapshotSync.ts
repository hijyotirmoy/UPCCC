import { doc, getDoc, setDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";

const FIRESTORE_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("Firestore snapshot operation timed out")), ms)
    ),
  ]);
}

/**
 * Saves a JSON snapshot payload to Firestore `app_settings/{docId}`.
 * Uses JSON string serialization so large nested payloads stay compact and exact.
 */
export async function saveSnapshotToFirestore(docId: string, payload: any): Promise<void> {
  if (!isFirebaseConfigured || !db || !payload) return;
  try {
    const payloadJson = JSON.stringify(payload);
    // Guard against Firestore's 1 MiB document limit (~950 KB safety ceiling)
    const byteSize =
      typeof TextEncoder !== "undefined" ? new TextEncoder().encode(payloadJson).length : payloadJson.length;
    if (byteSize > 950_000) {
      console.warn(`[SnapshotSync] Payload for ${docId} exceeds 950KB; skipping Firestore write.`);
      return;
    }
    await withTimeout(
      setDoc(
        doc(db, "app_settings", docId),
        {
          payloadJson,
          sync_time: payload?.sync_time || new Date().toISOString(),
          updatedAt: Date.now(),
        },
        { merge: true }
      ),
      FIRESTORE_TIMEOUT_MS
    );
  } catch (err: any) {
    console.warn(`[SnapshotSync] Could not save ${docId} to Firestore:`, err?.message || err);
  }
}

/**
 * Reads a JSON snapshot payload from Firestore `app_settings/{docId}`.
 */
export async function readSnapshotFromFirestore(docId: string): Promise<any | null> {
  if (!isFirebaseConfigured || !db) return null;
  try {
    const snap = await withTimeout(getDoc(doc(db, "app_settings", docId)), FIRESTORE_TIMEOUT_MS);
    if (!snap.exists()) return null;
    const data = snap.data() as any;
    if (typeof data?.payloadJson === "string" && data.payloadJson) {
      return JSON.parse(data.payloadJson);
    }
    return null;
  } catch (err: any) {
    console.warn(`[SnapshotSync] Could not read ${docId} from Firestore:`, err?.message || err);
    return null;
  }
}

/**
 * Returns whichever snapshot has the newer `sync_time`.
 */
export function pickNewerSnapshot(a: any | null, b: any | null): { data: any | null; source: "a" | "b" | "none" } {
  if (a && b) {
    const ta = new Date(a.sync_time || 0).getTime() || 0;
    const tb = new Date(b.sync_time || 0).getTime() || 0;
    return tb > ta ? { data: b, source: "b" } : { data: a, source: "a" };
  }
  if (b) return { data: b, source: "b" };
  if (a) return { data: a, source: "a" };
  return { data: null, source: "none" };
}

/**
 * Browser-safe helper: if `payload` has a newer `sync_time` than Firestore `app_settings/{docId}`,
 * persists it to Firestore (requires an active Firebase Auth session or permissive rules).
 */
export async function syncSnapshotToFirestoreIfNewer(docId: string, payload: any): Promise<void> {
  if (!payload || !isFirebaseConfigured || !db) return;
  try {
    const remote = await readSnapshotFromFirestore(docId);
    const localTs = new Date(payload?.sync_time || 0).getTime() || 0;
    const remoteTs = new Date(remote?.sync_time || 0).getTime() || 0;
    if (!remote || localTs > remoteTs) {
      await saveSnapshotToFirestore(docId, payload);
    }
  } catch {}
}
