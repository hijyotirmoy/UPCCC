import fs from "fs";
import path from "path";

const ENV_LOCAL_PATH = path.join(process.cwd(), ".env.local");
const ENV_TMP_PATH = "/tmp/.env.runtime.json";

/**
 * Reads runtime environment overrides from .env.local (local) and /tmp/.env.runtime.json (serverless fallback).
 */
export function readServerEnv(): Record<string, string> {
  const result: Record<string, string> = {};

  if (fs.existsSync(ENV_LOCAL_PATH)) {
    try {
      const content = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#")) {
          const eqIdx = trimmed.indexOf("=");
          if (eqIdx > 0) {
            const key = trimmed.slice(0, eqIdx).trim();
            const val = trimmed.slice(eqIdx + 1).trim();
            result[key] = val;
          }
        }
      }
    } catch {}
  }

  if (fs.existsSync(ENV_TMP_PATH)) {
    try {
      const tmpJson = JSON.parse(fs.readFileSync(ENV_TMP_PATH, "utf-8"));
      if (tmpJson && typeof tmpJson === "object") {
        for (const [k, v] of Object.entries(tmpJson)) {
          if (typeof v === "string") {
            result[k] = v;
          }
        }
      }
    } catch {}
  }

  return result;
}

/**
 * Gets an environment variable, checking process.env first, then .env.local / /tmp fallback.
 */
export function getServerEnvVar(key: string, defaultValue = ""): string {
  if (process.env[key]) return process.env[key] as string;
  const stored = readServerEnv();
  return stored[key] || defaultValue;
}

/**
 * Persists environment variable updates to .env.local (when writable),
 * falls back to /tmp/.env.runtime.json on read-only filesystems (e.g., Vercel),
 * and updates process.env for the active runtime.
 */
export function writeServerEnv(updates: Record<string, string>): { persistedTo: "env.local" | "tmp" | "memory" } {
  for (const [k, v] of Object.entries(updates)) {
    process.env[k] = v;
  }

  // Try writing to .env.local first (works in local dev/self-hosted)
  try {
    let lines: string[] = [];
    if (fs.existsSync(ENV_LOCAL_PATH)) {
      lines = fs.readFileSync(ENV_LOCAL_PATH, "utf-8").split("\n");
    }

    const updatedKeys = new Set<string>();
    const newLines = lines.map((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          if (key in updates) {
            updatedKeys.add(key);
            return `${key}=${updates[key]}`;
          }
        }
      }
      return line;
    });

    for (const [k, v] of Object.entries(updates)) {
      if (!updatedKeys.has(k)) {
        newLines.push(`${k}=${v}`);
      }
    }

    fs.writeFileSync(ENV_LOCAL_PATH, newLines.join("\n").trim() + "\n", "utf-8");
    return { persistedTo: "env.local" };
  } catch {
    // Read-only filesystem (e.g., Vercel): fallback to /tmp/.env.runtime.json
    try {
      let existing: Record<string, string> = {};
      if (fs.existsSync(ENV_TMP_PATH)) {
        existing = JSON.parse(fs.readFileSync(ENV_TMP_PATH, "utf-8")) || {};
      }
      const merged = { ...existing, ...updates };
      fs.writeFileSync(ENV_TMP_PATH, JSON.stringify(merged, null, 2), "utf-8");
      return { persistedTo: "tmp" };
    } catch {
      return { persistedTo: "memory" };
    }
  }
}
