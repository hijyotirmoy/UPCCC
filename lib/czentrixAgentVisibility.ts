import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";

export const CZ_AGENT_IDS: readonly string[] = [];

export const HIDDEN_CZENTRIX_AGENTS_STORAGE_KEY = "ekms_hidden_czentrix_agents_v1";
const HIDDEN_CZENTRIX_AGENTS_FIRESTORE_DOC = "ekms_hidden_czentrix_agents";
export const HIDDEN_CZENTRIX_AGENTS_EVENT = "ekms_hidden_czentrix_agents_updated";

export function getHiddenCZentrixAgents(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HIDDEN_CZENTRIX_AGENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function saveHiddenCZentrixAgents(hiddenIds: string[]): Promise<void> {
  const normalized = Array.from(new Set(hiddenIds.map(String)));
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(HIDDEN_CZENTRIX_AGENTS_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(HIDDEN_CZENTRIX_AGENTS_EVENT, { detail: normalized }));
    } catch {}
  }

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, "app_settings", HIDDEN_CZENTRIX_AGENTS_FIRESTORE_DOC),
        { hiddenIds: normalized, updatedAt: Date.now() },
        { merge: true }
      );
    } catch (err) {
      console.warn("[CZentrixVisibility] Could not save hidden agent IDs to Firestore:", err);
    }
  }
}

export function subscribeHiddenCZentrixAgents(onChange: (hiddenIds: string[]) => void): () => void {
  onChange(getHiddenCZentrixAgents());

  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (Array.isArray(detail)) {
      onChange(detail.map(String));
    }
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key === HIDDEN_CZENTRIX_AGENTS_STORAGE_KEY) {
      onChange(getHiddenCZentrixAgents());
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener(HIDDEN_CZENTRIX_AGENTS_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
  }

  let unsubFirestore: (() => void) | undefined;
  if (isFirebaseConfigured && db) {
    try {
      unsubFirestore = onSnapshot(doc(db, "app_settings", HIDDEN_CZENTRIX_AGENTS_FIRESTORE_DOC), (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as any;
        if (Array.isArray(data?.hiddenIds)) {
          const normalized = data.hiddenIds.map(String);
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(HIDDEN_CZENTRIX_AGENTS_STORAGE_KEY, JSON.stringify(normalized));
            } catch {}
          }
          onChange(normalized);
        }
      });
    } catch {}
  }

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener(HIDDEN_CZENTRIX_AGENTS_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    }
    if (unsubFirestore) unsubFirestore();
  };
}
