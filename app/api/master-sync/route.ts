import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import { runCZentrixExtraction } from "@/lib/czentrixExtractor";
import { runDhwaniCrmExtraction } from "@/lib/dhwaniCrmExtractor";

const execFileAsync = promisify(execFile);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { from_date, to_date } = body;
    const startDate = typeof from_date === "string" && DATE_RE.test(from_date) ? from_date : "2026-09-01";
    const endDate =
      typeof to_date === "string" && DATE_RE.test(to_date) ? to_date : new Date().toISOString().slice(0, 10);

    console.log(`[Master Sync] Initiating unified synchronization from ${startDate} to ${endDate}...`);

    const errors: string[] = [];
    const results: Record<string, any> = {};

    // 1. Sync C-Zentrix Telephony (Pure Node.js)
    try {
      console.log("[Master Sync] 1/3: Running C-Zentrix Extractor...");
      const czData = await runCZentrixExtraction(startDate, endDate);
      results.czentrix = { success: true, sync_time: czData.sync_time };
    } catch (e: any) {
      console.warn("[Master Sync] C-Zentrix sync warning:", e.message);
      errors.push(`C-Zentrix: ${e.message}`);
    }

    // 2. Sync Dhwani CRM (Pure Node.js)
    try {
      console.log("[Master Sync] 2/3: Running Dhwani CRM Extractor...");
      const crmData = await runDhwaniCrmExtraction();
      results.dhwani_crm = { success: true, sync_time: crmData.sync_time };
    } catch (e: any) {
      console.warn("[Master Sync] Dhwani CRM sync warning:", e.message);
      errors.push(`Dhwani CRM: ${e.message}`);
    }

    // 3. Run CRM x C-Zentrix Correlator (Local Python if available; graceful snapshot fallback on serverless)
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const correlatorScript = path.join(process.cwd(), "scripts", "crm_czentrix_correlator.py");
    if (!isServerless && fs.existsSync(correlatorScript)) {
      try {
        console.log("[Master Sync] 3/3: Running Cross-Platform Correlator...");
        const { stdout: corrOut } = await execFileAsync(
          "python",
          [correlatorScript, "--start", startDate, "--end", endDate],
          { timeout: 120000 }
        );
        results.correlator = { success: true, stdout: corrOut.slice(-300) };
      } catch (e: any) {
        console.warn("[Master Sync] Correlator warning:", e.message);
        results.correlator = { success: false, skipped: true, reason: e.message };
      }
    } else {
      results.correlator = { success: true, mode: "snapshot" };
    }

    // Check outputs
    const correlatedPath = path.join(process.cwd(), "public", "data", "crm_czentrix_correlated.json");
    let correlatedData = null;
    if (fs.existsSync(correlatedPath)) {
      try {
        correlatedData = JSON.parse(fs.readFileSync(correlatedPath, "utf-8"));
      } catch {}
    }

    return NextResponse.json({
      success: true,
      message: "Master Synchronization complete! C-Zentrix Telephony, Dhwani CRM, and Correlated Intelligence updated.",
      timestamp: new Date().toISOString(),
      results,
      errors: errors.length > 0 ? errors : undefined,
      data: correlatedData,
    });
  } catch (err: any) {
    console.error("[Master Sync Error]:", err);
    return NextResponse.json(
      {
        success: false,
        message: err.message || "Failed to execute Master Sync",
      },
      { status: 500 }
    );
  }
}
