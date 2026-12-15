import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }
    const { prompt, headers, sampleRows, folderName } = body;

    if (!headers || !Array.isArray(headers) || headers.length === 0) {
      return NextResponse.json({ error: "Missing or invalid headers" }, { status: 400 });
    }

    const apiKey = process.env.GROQ_API_KEY || "";

    if (!apiKey) {
      return NextResponse.json(
        { error: "GROQ_API_KEY is not configured in server environment (.env.local)" },
        { status: 500 }
      );
    }

    const userInstructions = prompt?.trim() || `Analyze the columns for "${folderName || 'this dataset'}" and automatically determine the best entity name (e.g. Sales Rep, Agent, Officer), primary volume metric, conversion/success metric, and secondary metric.`;

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          {
            role: "system",
            content: `You are an AI Business Intelligence Analyst.
Analyze spreadsheet column headers and sample data to configure custom team performance tracking metrics (e.g. for Sales, Telecalling, Surveyors, Support, Field Operations).

Return a valid JSON object matching this schema:
{
  "entityTitle": "Entity Title (e.g. Sales Rep, Agent Name, Telecaller, Executive)",
  "agentColumn": "exact column name from headers representing the person/agent",
  "metric1Title": "Primary Volume Title (e.g. Total Sales, Calls Attempted, Total Leads, Surveys Taken)",
  "metric1Column": "column name or 'COUNT_ROWS'",
  "metric1Aggregation": "count" | "sum",
  "metric2Title": "Success/Conversion Title (e.g. Closed Deals, Confirmed Bookings, Answered Calls, Converted)",
  "metric2Column": "column name to check for success condition (e.g. Status, Category, Confirmed, Deal Status)",
  "metric2Condition": {
    "operator": "equals" | "contains" | "is_not_empty",
    "value": "string value that indicates success (e.g. Closed, Confirmed, Answered, Yes, 1)"
  },
  "metric2Aggregation": "count" | "sum",
  "metric3Title": "Secondary KPI Title (e.g. Revenue (₹), Talktime (s), Followups, Average Deal, ESIC Awareness)",
  "metric3Column": "column name for secondary metric or null",
  "metric3Condition": {
    "operator": "equals" | "contains" | "is_not_empty",
    "value": "string value that indicates success/match (e.g. Yes, Answered, 1, or empty for all non-empty)"
  },
  "metric3Aggregation": "sum" | "count" | "avg",
  "rateTitle": "Conversion / Win Rate Label (e.g. Conversion %, Win Rate %, Success Rate %)",
  "chartTitle": "Benchmarking Chart Title"
}

IMPORTANT: Only output raw valid JSON without markdown code fences or conversational text.`,
          },
          {
            role: "user",
            content: `Folder / Dataset Name: "${folderName || 'Dataset'}"
Available Columns: ${JSON.stringify(headers)}
Sample Rows: ${JSON.stringify((sampleRows || []).slice(0, 5))}
User Request / Goal: "${userInstructions}"`,
          },
        ],
        temperature: 0.1,
        max_tokens: 600,
      }),
    });

    if (!groqResponse.ok) {
      const errText = await groqResponse.text();
      console.error("[Groq Configure Metrics Error]:", errText);
      return NextResponse.json({ error: "Groq API error", details: errText }, { status: groqResponse.status });
    }

    const data = await groqResponse.json();
    const rawContent = data.choices?.[0]?.message?.content || "";
    const cleanJson = rawContent.replace(/```json/gi, "").replace(/```/g, "").trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json({ error: "AI returned non-JSON response" }, { status: 502 });
    }
    let parsed: any;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      return NextResponse.json({ error: "AI returned malformed JSON" }, { status: 502 });
    }

    return NextResponse.json({
      config: {
        entityTitle: parsed.entityTitle || "Agent",
        agentColumn: parsed.agentColumn || headers[0],
        metric1Title: parsed.metric1Title || "Total Records",
        metric1Column: parsed.metric1Column || "COUNT_ROWS",
        metric1Aggregation: parsed.metric1Aggregation || "count",
        metric2Title: parsed.metric2Title || "Converted / Confirmed",
        metric2Column: parsed.metric2Column || headers[0],
        metric2Condition: parsed.metric2Condition || { operator: "is_not_empty", value: "" },
        metric2Aggregation: parsed.metric2Aggregation || "count",
        metric3Title: parsed.metric3Title || "Secondary KPI",
        metric3Column: parsed.metric3Column || undefined,
        metric3Condition: parsed.metric3Condition || { operator: "is_not_empty", value: "" },
        metric3Aggregation: parsed.metric3Aggregation || "count",
        rateTitle: parsed.rateTitle || "Conversion Rate",
        chartTitle: parsed.chartTitle || `Performance Benchmarking by ${parsed.entityTitle || "Agent"}`,
      },
    });
  } catch (error: any) {
    console.error("[AI Configure Route Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to configure metrics" }, { status: 500 });
  }
}
