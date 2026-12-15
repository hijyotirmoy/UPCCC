import { NextRequest, NextResponse } from "next/server";
import { verifyCZentrixCredentials } from "@/lib/czentrixExtractor";
import { getServerEnvVar, writeServerEnv } from "@/lib/serverEnv";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const username = getServerEnvVar("CZENTRIX_USERNAME");
    const password = getServerEnvVar("CZENTRIX_PASSWORD");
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
        { success: false, error: "Please provide both C-Zentrix ID and Password." },
        { status: 200 }
      );
    }

    try {
      await verifyCZentrixCredentials(username, password);
    } catch (err: any) {
      const msg = String(err?.message || "Could not log in to C-Zentrix.");
      console.warn("[C-Zentrix Credentials Test] Authentication rejected:", msg);
      return NextResponse.json(
        {
          success: false,
          error: "Invalid C-Zentrix ID or Password. Authentication failed.",
          details: msg.includes("Authentication failed")
            ? "C-Zentrix cloud rejected these credentials."
            : msg,
        },
        { status: 200 }
      );
    }

    const { persistedTo } = writeServerEnv({
      CZENTRIX_USERNAME: username,
      CZENTRIX_PASSWORD: password,
    });

    console.log(`[C-Zentrix Auth] Credentials verified and saved (${persistedTo}) for '${username}'.`);

    return NextResponse.json({
      success: true,
      message: "C-Zentrix credentials verified and securely saved to environment.",
      username: `${username.slice(0, 3)}***`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}
