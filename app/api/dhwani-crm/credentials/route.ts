import { NextRequest, NextResponse } from "next/server";
import { verifyDhwaniCrmCredentials } from "@/lib/dhwaniCrmExtractor";
import { getServerEnvVar, writeServerEnv } from "@/lib/serverEnv";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const username = getServerEnvVar("DHWANI_CRM_USERNAME");
    const password = getServerEnvVar("DHWANI_CRM_PASSWORD");
    const isConfigured = Boolean(username && password);

    return NextResponse.json({
      success: true,
      configured: isConfigured,
      username: username ? `${username.slice(0, 3)}***` : "",
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = (body?.username || "").trim();
    const password = (body?.password || "").trim();

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: "Please provide both Dhwani CRM ID / Email and Password." },
        { status: 200 }
      );
    }

    try {
      await verifyDhwaniCrmCredentials(username, password, "https://xurakhya.piramalswasthya.org");
    } catch (err: any) {
      const msg = String(err?.message || "Could not log in to Dhwani CRM.");
      console.warn("[Dhwani CRM Credentials Test] Authentication rejected:", msg);
      return NextResponse.json(
        {
          success: false,
          error: "Invalid Dhwani CRM ID or Password. Authentication failed.",
          details: msg.includes("Invalid login credentials")
            ? "Dhwani CRM portal (xurakhya.piramalswasthya.org) rejected these credentials."
            : msg,
        },
        { status: 200 }
      );
    }

    const { persistedTo } = writeServerEnv({
      DHWANI_CRM_USERNAME: username,
      DHWANI_CRM_PASSWORD: password,
      DHWANI_CRM_URL: "https://xurakhya.piramalswasthya.org",
    });

    console.log(`[Dhwani CRM Auth] Credentials verified and saved (${persistedTo}) for '${username}'.`);

    return NextResponse.json({
      success: true,
      message: "Dhwani CRM credentials verified and securely saved to environment.",
      username: `${username.slice(0, 3)}***`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}
