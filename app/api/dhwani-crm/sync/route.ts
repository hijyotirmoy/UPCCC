import { NextResponse } from "next/server";
import { readLatestDhwaniCrmSnapshotAsync, runDhwaniCrmExtraction } from "@/lib/dhwaniCrmExtractor";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  try {
    const resultData = await readLatestDhwaniCrmSnapshotAsync();
    return NextResponse.json({
      success: true,
      data: resultData,
      lastSync: resultData?.sync_time || null,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}

export async function POST() {
  try {
    console.log("[Dhwani CRM Sync] Triggering pure Node.js report extraction...");
    const resultData = await runDhwaniCrmExtraction();
    console.log("[Dhwani CRM Sync] ✓ Extraction completed successfully at", resultData.sync_time);

    return NextResponse.json({
      success: true,
      message: "Dhwani CRM reports & statistics extracted successfully.",
      sync_time: resultData.sync_time,
      data: resultData,
    });
  } catch (error: any) {
    const fallbackData = await readLatestDhwaniCrmSnapshotAsync();
    const msg = String(error?.message || "Dhwani CRM extraction failed.");
    console.warn("[Dhwani CRM Sync] Extraction notice:", msg);

    if (msg.includes("required for authentication") || msg.includes("Login Failed")) {
      return NextResponse.json({
        success: false,
        error: "Dhwani CRM credentials not configured or rejected. Please update in Settings.",
        data: fallbackData,
      });
    }

    return NextResponse.json({
      success: false,
      error: msg,
      data: fallbackData,
    });
  }
}
