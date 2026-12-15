import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }
    const { prompt, headers, columnTypes } = body;

    if (!prompt || typeof prompt !== "string" || !headers || !Array.isArray(headers)) {
      return NextResponse.json({ error: "Missing required prompt or headers" }, { status: 400 });
    }

    const apiKey = process.env.GROQ_API_KEY || "";

    if (!apiKey) {
      return NextResponse.json(
        { error: "GROQ_API_KEY is not configured in server environment (.env.local)" },
        { status: 500 }
      );
    }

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
            content: `You are an AI Business Intelligence and Data Visualization Expert.
Given a list of column headers from an uploaded spreadsheet and a user prompt, return a valid JSON object matching the DashboardWidget specification.
Allowed chartTypes: "bar", "horizontal_bar", "line", "area", "pie", "doughnut", "kpi", "table".
Allowed aggregations: "count", "sum", "avg", "min", "max".
Allowed widths: "third", "half", "two-thirds", "full".
Allowed colorSchemes: "indigo", "cyan", "emerald", "amber", "rose", "purple", "multi".

Only output raw JSON without markdown code fences or conversational filler.
Format:
{
  "title": "Concise Chart Title",
  "description": "Short explanation",
  "chartType": "bar",
  "xAxisKey": "exact column name from headers",
  "yAxisKey": "exact column name or null",
  "aggregation": "count",
  "width": "half",
  "colorScheme": "indigo"
}`,
          },
          {
            role: "user",
            content: `Available Columns: ${JSON.stringify(headers)}
Column Types: ${JSON.stringify(columnTypes || {})}
User Request: "${prompt.trim()}"`,
          },
        ],
        temperature: 0.1,
        max_tokens: 400,
      }),
    });

    if (!groqResponse.ok) {
      const errText = await groqResponse.text();
      console.error("[Groq Server API Error]:", errText);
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
      widget: {
        id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: parsed.title || prompt,
        description: parsed.description,
        chartType: parsed.chartType || "bar",
        xAxisKey: parsed.xAxisKey || headers[0],
        yAxisKey: parsed.yAxisKey || undefined,
        aggregation: parsed.aggregation || "count",
        width: parsed.width || "half",
        colorScheme: parsed.colorScheme || "indigo",
        aiPrompt: prompt.trim(),
      },
    });
  } catch (error: any) {
    console.error("[AI Generate Route Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to generate chart" }, { status: 500 });
  }
}
