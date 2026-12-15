import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import { readLatestCZentrixSnapshotAsync, runCZentrixExtraction } from "@/lib/czentrixExtractor";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 300;

export interface SyncSlotConfig {
  id: number;
  label: string;
  time: string;
  active: boolean;
}

const DEFAULT_SLOTS: SyncSlotConfig[] = [
  { id: 1, label: "Slot 1 (Morning)", time: "", active: false },
  { id: 2, label: "Slot 2 (Mid-Day)", time: "", active: false },
  { id: 3, label: "Slot 3 (Evening)", time: "", active: false },
  { id: 4, label: "Slot 4 (Night Cutoff)", time: "", active: false },
];

const SCHEDULE_FILE = path.join(process.cwd(), "public", "data", "sync_schedule.json");
const SCHEDULE_TMP_FILE = "/tmp/sync_schedule.json";
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

function getScheduleSlots(): SyncSlotConfig[] {
  for (const file of [SCHEDULE_TMP_FILE, SCHEDULE_FILE]) {
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
        if (Array.isArray(parsed?.slots) && parsed.slots.length > 0) {
          return parsed.slots.slice(0, 4).map((s: any, idx: number) => {
            if (typeof s === "string") {
              const trimmed = s.trim();
              return {
                id: idx + 1,
                label: DEFAULT_SLOTS[idx]?.label || `Slot ${idx + 1}`,
                time: trimmed,
                active: Boolean(trimmed && trimmed !== "00:00" && trimmed.includes(":")),
              };
            }
            return {
              id: s.id || idx + 1,
              label: s.label || DEFAULT_SLOTS[idx]?.label || `Slot ${idx + 1}`,
              time: typeof s.time === "string" ? s.time.trim() : "",
              active: Boolean(s.active && s.time && s.time.trim().includes(":")),
            };
          });
        }
      }
    } catch {}
  }
  return DEFAULT_SLOTS;
}

let activeTimeouts: NodeJS.Timeout[] = [];
let checkInterval: NodeJS.Timeout | null = null;
let lastTriggeredMinute: string = "";

function triggerExtraction(source: string = "SCHEDULED") {
  console.log(`[C-Zentrix Cloud Auto-Sync (${source})] Running pure Node.js Extractor (Login -> Extract Data -> Logout)...`);
  runCZentrixExtraction()
    .then((res) => {
      console.log(`[C-Zentrix Cloud Auto-Sync] ✓ Extraction finished cleanly at ${res.sync_time}.`);
    })
    .catch((err) => {
      console.error(`[C-Zentrix Cloud Auto-Sync] Extraction notice:`, err?.message || err);
    });
}

function scheduleAutoSyncSlots() {
  activeTimeouts.forEach((t) => clearTimeout(t));
  activeTimeouts = [];

  const slots = getScheduleSlots();
  const activeSlots = slots.filter((s) => s.active && s.time && s.time.includes(":"));

  if (activeSlots.length === 0) {
    if (checkInterval) {
      clearInterval(checkInterval);
      checkInterval = null;
    }
    console.log("[C-Zentrix Scheduler] All auto-sync slots are inactive. Sync only triggers on manual click.");
    return;
  }

  const now = new Date();

  activeSlots.forEach((slot) => {
    const [hh, mm] = slot.time.split(":").map(Number);
    if (isNaN(hh) || isNaN(mm)) return;

    const target = new Date(now);
    target.setHours(hh, mm, 0, 0);
    if (now >= target) {
      target.setDate(target.getDate() + 1);
    }
    const msUntilTarget = target.getTime() - now.getTime();
    console.log(
      `[C-Zentrix Scheduler] Auto-sync scheduled for ${slot.label} at ${slot.time} (in ${Math.round(msUntilTarget / 60000)} mins).`
    );

    const timer = setTimeout(() => {
      triggerExtraction(`SLOT_${slot.time}`);
      scheduleAutoSyncSlots();
    }, msUntilTarget);

    activeTimeouts.push(timer);
  });

  // Secondary backup minute check (runs every 30s to guarantee zero missed slots even if clock drifts)
  if (!checkInterval) {
    checkInterval = setInterval(() => {
      const currentNow = new Date();
      const currentHH = String(currentNow.getHours()).padStart(2, "0");
      const currentMM = String(currentNow.getMinutes()).padStart(2, "0");
      const currentKey = `${currentNow.toDateString()}_${currentHH}:${currentMM}`;

      if (currentKey === lastTriggeredMinute) return;

      const currentSlots = getScheduleSlots();
      const matchingSlot = currentSlots.find(
        (s) => s.active && s.time === `${currentHH}:${currentMM}`
      );

      if (matchingSlot) {
        lastTriggeredMinute = currentKey;
        console.log(`[C-Zentrix Interval Watcher] Triggering scheduled sync for slot ${matchingSlot.label} (${matchingSlot.time})`);
        triggerExtraction(`INTERVAL_${matchingSlot.time}`);
      }
    }, 30000);
  }
}

// Initialize scheduler only in persistent (non-serverless) environments
if (!IS_SERVERLESS) {
  scheduleAutoSyncSlots();
}

export async function GET() {
  try {
    const resultData = await readLatestCZentrixSnapshotAsync();
    const slots = getScheduleSlots();
    return NextResponse.json(
      {
        success: true,
        data: resultData,
        schedule: slots,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 200 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    // Handle updating auto-sync schedule slots
    if (body?.action === "set_schedule" && Array.isArray(body?.slots)) {
      const cleanSlots: SyncSlotConfig[] = body.slots.slice(0, 4).map((s: any, idx: number) => {
        if (typeof s === "string") {
          const t = s.trim();
          return {
            id: idx + 1,
            label: DEFAULT_SLOTS[idx]?.label || `Slot ${idx + 1}`,
            time: t,
            active: Boolean(t && t !== "00:00" && t.includes(":")),
          };
        }
        return {
          id: s.id || idx + 1,
          label: s.label || DEFAULT_SLOTS[idx]?.label || `Slot ${idx + 1}`,
          time: typeof s.time === "string" ? s.time.trim() : "",
          active: Boolean(s.active && s.time && s.time.trim().includes(":")),
        };
      });

      const payload = JSON.stringify({ slots: cleanSlots, updatedAt: new Date().toISOString() }, null, 2);
      try {
        const dir = path.dirname(SCHEDULE_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(SCHEDULE_FILE, payload, "utf-8");
      } catch {
        // Read-only filesystem (e.g. Vercel): fallback to /tmp
        fs.writeFileSync(SCHEDULE_TMP_FILE, payload, "utf-8");
      }

      if (!IS_SERVERLESS) {
        scheduleAutoSyncSlots();
      }

      return NextResponse.json({
        success: true,
        message: "Auto-sync schedule updated successfully.",
        slots: cleanSlots,
      });
    }

    // Default: Trigger manual/immediate extraction pull (Pure Node.js, works on Vercel & local)
    const startDate = typeof body?.start_date === "string" && body.start_date ? body.start_date : undefined;
    const endDate = typeof body?.end_date === "string" && body.end_date ? body.end_date : undefined;

    try {
      const resultData = await runCZentrixExtraction(startDate, endDate);
      // Also sync today's CRM <-> C-Zentrix Agent Analytics correlation so all pages stay in sync
      const correlatorScript = path.join(process.cwd(), "scripts", "crm_czentrix_correlator.py");
      if (!IS_SERVERLESS && fs.existsSync(correlatorScript)) {
        const todayLocal = new Date().toLocaleDateString("en-CA");
        const corrStart = startDate && startDate >= "2026-12-14" ? startDate : todayLocal;
        const corrEnd = endDate && endDate >= corrStart ? endDate : todayLocal;
        execFileAsync("python", [correlatorScript, "--start", corrStart, "--end", corrEnd], {
          timeout: 120000,
          env: { ...process.env },
        }).catch((e) => {
          console.warn("[C-Zentrix Sync] Correlator background sync notice:", e?.message);
        });
      }
      return NextResponse.json(
        {
          success: true,
          message: "C-Zentrix Cloud extraction executed successfully.",
          data: resultData,
          sync_time: resultData.sync_time,
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          },
        }
      );
    } catch (err: any) {
      const fallbackData = await readLatestCZentrixSnapshotAsync();
      const msg = String(err?.message || "C-Zentrix extraction failed.");
      const userError =
        msg.includes("Authentication failed") || msg.includes("Invalid C-Zentrix ID")
          ? "Authentication failed: Invalid C-Zentrix ID or Password. Please update credentials in Settings."
          : msg;
      return NextResponse.json(
        {
          success: false,
          error: userError,
          data: fallbackData,
          sync_time: fallbackData?.sync_time || new Date().toISOString(),
        },
        { status: 200 }
      );
    }
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 200 }
    );
  }
}
