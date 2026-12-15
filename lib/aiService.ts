import { DashboardWidget, BeneficiaryRecord, SurveyDataset, AggregationType, WidgetType, WidgetWidth } from "./types";

export interface AIChartSuggestion {
  title: string;
  description: string;
  chartType: DashboardWidget["chartType"];
  xAxisKey: string;
  yAxisKey?: string;
  aggregation: AggregationType;
  width: WidgetWidth;
  colorScheme: DashboardWidget["colorScheme"];
}

const COLOR_SCHEMES: DashboardWidget["colorScheme"][] = [
  "indigo",
  "cyan",
  "emerald",
  "amber",
  "rose",
  "purple",
  "multi",
];

/**
 * Generate Smart Heuristic Chart Suggestions based on available columns
 */
export function generateSmartSuggestions(
  headers: string[],
  columnTypes: Record<string, "number" | "string" | "date" | "boolean"> = {}
): AIChartSuggestion[] {
  const suggestions: AIChartSuggestion[] = [];
  const lowerHeaders = headers.map((h) => ({ original: h, lower: h.trim().toLowerCase() }));

  const numCols = headers.filter((h) => columnTypes[h] === "number" || isLikelyNumeric(h));
  const catCols = headers.filter((h) => columnTypes[h] !== "number");

  // 1. KPI Cards for Total Records / Primary Metrics
  if (numCols.length > 0) {
    const primaryNum = numCols[0];
    suggestions.push({
      title: `Average ${primaryNum}`,
      description: `Calculates mean across all records`,
      chartType: "kpi",
      xAxisKey: primaryNum,
      aggregation: "avg",
      width: "third",
      colorScheme: "emerald",
    });
  }

  // 2. Categorical Distribution (Bar Chart)
  if (catCols.length > 0) {
    const primaryCat = findBestCategoricalColumn(lowerHeaders) || catCols[0];
    suggestions.push({
      title: `${primaryCat} Breakdown`,
      description: `Count of records grouped by ${primaryCat}`,
      chartType: "bar",
      xAxisKey: primaryCat,
      aggregation: "count",
      width: "half",
      colorScheme: "indigo",
    });
  }

  // 3. Proportional Breakdown (Doughnut Chart)
  if (catCols.length > 1) {
    const secondCat = catCols[1];
    suggestions.push({
      title: `${secondCat} Share`,
      description: `Percentage distribution of ${secondCat}`,
      chartType: "doughnut",
      xAxisKey: secondCat,
      aggregation: "count",
      width: "half",
      colorScheme: "multi",
    });
  }

  // 4. Metric vs Category Comparison (Bar / Area Chart)
  if (catCols.length > 0 && numCols.length > 0) {
    suggestions.push({
      title: `Total ${numCols[0]} by ${catCols[0]}`,
      description: `Aggregated sum of ${numCols[0]} across ${catCols[0]}`,
      chartType: "bar",
      xAxisKey: catCols[0],
      yAxisKey: numCols[0],
      aggregation: "sum",
      width: "full",
      colorScheme: "cyan",
    });
  }

  // 5. Date / Time Trend (Line Chart)
  const dateCol = headers.find((h) => columnTypes[h] === "date" || h.toLowerCase().includes("date") || h.toLowerCase().includes("time"));
  if (dateCol) {
    suggestions.push({
      title: `Trend Over Time (${dateCol})`,
      description: `Daily volume over time`,
      chartType: "line",
      xAxisKey: dateCol,
      aggregation: "count",
      width: "full",
      colorScheme: "purple",
    });
  }

  return suggestions;
}

function isLikelyNumeric(header: string): boolean {
  const h = header.toLowerCase();
  return (
    h.includes("amount") ||
    h.includes("expense") ||
    h.includes("spend") ||
    h.includes("duration") ||
    h.includes("cost") ||
    h.includes("price") ||
    h.includes("count") ||
    h.includes("age") ||
    h.includes("score") ||
    h.includes("rating")
  );
}

function findBestCategoricalColumn(headers: { original: string; lower: string }[]): string | null {
  const priorities = ["agent", "telecaller", "status", "disposition", "willingness", "reason", "district", "city", "gender", "department", "category"];
  for (const p of priorities) {
    const match = headers.find((h) => h.lower.includes(p));
    if (match) return match.original;
  }
  return null;
}

/**
 * AI Natural Language Chart Generator
 * Calls secure server API route /api/ai/generate-chart (which reads GROQ_API_KEY from .env.local)
 * with graceful fallback to client-side smart heuristic engine.
 */
export async function generateChartFromPrompt(
  prompt: string,
  headers: string[],
  columnTypes: Record<string, "number" | "string" | "date" | "boolean"> = {},
  groqApiKey?: string
): Promise<DashboardWidget> {
  const cleanPrompt = prompt.trim();

  // 1. Try secure server-side API first
  try {
    const response = await fetch("/api/ai/generate-chart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: cleanPrompt, headers, columnTypes }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.widget) {
        return data.widget;
      }
    }
  } catch (err) {
    console.warn("Server AI chart endpoint error, falling back to smart heuristic:", err);
  }

  // 2. Smart Heuristic Fallback
  return generateHeuristicChart(cleanPrompt, headers, columnTypes);
}

function generateHeuristicChart(
  prompt: string,
  headers: string[],
  columnTypes: Record<string, "number" | "string" | "date" | "boolean"> = {}
): DashboardWidget {
  const p = prompt.toLowerCase();
  let chartType: DashboardWidget["chartType"] = "bar";
  let aggregation: AggregationType = "count";
  let width: WidgetWidth = "half";
  let colorScheme: DashboardWidget["colorScheme"] = "indigo";

  if (p.includes("pie")) chartType = "pie";
  else if (p.includes("doughnut") || p.includes("donut") || p.includes("share") || p.includes("proportion")) chartType = "doughnut";
  else if (p.includes("line") || p.includes("trend") || p.includes("over time")) chartType = "line";
  else if (p.includes("area")) chartType = "area";
  else if (p.includes("horizontal") || p.includes("ranking") || p.includes("leaderboard")) chartType = "horizontal_bar";
  else if (p.includes("kpi") || p.includes("metric") || p.includes("total") || p.includes("summary")) chartType = "kpi";
  else if (p.includes("table") || p.includes("grid")) chartType = "table";

  if (p.includes("average") || p.includes("avg") || p.includes("mean")) aggregation = "avg";
  else if (p.includes("sum") || p.includes("total spend") || p.includes("total amount")) aggregation = "sum";
  else if (p.includes("min") || p.includes("lowest")) aggregation = "min";
  else if (p.includes("max") || p.includes("highest")) aggregation = "max";

  // Find best matching X axis column from prompt
  let matchedX: string | undefined = undefined;
  for (const h of headers) {
    if (p.includes(h.toLowerCase())) {
      matchedX = h;
      break;
    }
  }
  if (!matchedX) {
    matchedX = headers[0] || "Category";
  }

  // Find best matching Y axis column if aggregation requires numeric
  let matchedY: string | undefined = undefined;
  if (aggregation !== "count") {
    const numCols = headers.filter((h) => columnTypes[h] === "number" || isLikelyNumeric(h));
    for (const nh of numCols) {
      if (p.includes(nh.toLowerCase())) {
        matchedY = nh;
        break;
      }
    }
    if (!matchedY && numCols.length > 0) {
      matchedY = numCols[0];
    }
  }

  if (chartType === "kpi") width = "third";
  else if (chartType === "line" || chartType === "area" || chartType === "table") width = "full";

  return {
    id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: prompt.charAt(0).toUpperCase() + prompt.slice(1),
    chartType,
    xAxisKey: matchedX,
    yAxisKey: matchedY,
    aggregation,
    width,
    colorScheme,
    aiPrompt: prompt,
  };
}

/**
 * Aggregate raw records based on widget configuration
 */
export function computeWidgetData(
  widget: DashboardWidget,
  records: BeneficiaryRecord[]
): {
  chartData: any[];
  kpiValue?: string | number;
  kpiSubtext?: string;
  totalRecords: number;
} {
  if (!records || records.length === 0) {
    return { chartData: [], totalRecords: 0 };
  }

  const xKey = widget.xAxisKey;
  const yKey = widget.yAxisKey;
  const agg = widget.aggregation;

  // Filter records if filter is configured
  let filtered = records;
  if (widget.filterColumn && widget.filterValue) {
    filtered = records.filter((r) => {
      const val = r.rawRow ? r.rawRow[widget.filterColumn!] : (r as any)[widget.filterColumn!];
      return String(val || "").trim().toLowerCase() === widget.filterValue!.trim().toLowerCase();
    });
  }

  // Helper to extract value from record (checks rawRow first, then top-level fields)
  const getVal = (r: BeneficiaryRecord, key?: string): any => {
    if (!key) return undefined;
    if (r.rawRow && r.rawRow[key] !== undefined) return r.rawRow[key];
    return (r as any)[key];
  };

  // 1. KPI Widget Calculation
  if (widget.chartType === "kpi") {
    if (agg === "count" || !xKey) {
      return {
        chartData: [],
        kpiValue: filtered.length.toLocaleString("en-IN"),
        kpiSubtext: `Total records`,
        totalRecords: filtered.length,
      };
    }

    const numericValues: number[] = [];
    filtered.forEach((r) => {
      const raw = getVal(r, xKey);
      if (raw !== undefined && raw !== null && raw !== "") {
        const num = typeof raw === "number" ? raw : parseFloat(String(raw).replace(/[^0-9.-]+/g, ""));
        if (!isNaN(num)) numericValues.push(num);
      }
    });

    if (numericValues.length === 0) {
      return {
        chartData: [],
        kpiValue: "0",
        kpiSubtext: `No numeric data for ${xKey}`,
        totalRecords: filtered.length,
      };
    }

    let calculated = 0;
    if (agg === "sum") calculated = numericValues.reduce((a, b) => a + b, 0);
    else if (agg === "avg") calculated = Math.round((numericValues.reduce((a, b) => a + b, 0) / numericValues.length) * 10) / 10;
    else if (agg === "min") calculated = Math.min(...numericValues);
    else if (agg === "max") calculated = Math.max(...numericValues);

    const isCurrency = xKey.toLowerCase().includes("expense") || xKey.toLowerCase().includes("cost") || xKey.toLowerCase().includes("amount") || xKey.toLowerCase().includes("spend") || xKey.toLowerCase().includes("price");

    return {
      chartData: [],
      kpiValue: isCurrency ? `₹${calculated.toLocaleString("en-IN")}` : calculated.toLocaleString("en-IN"),
      kpiSubtext: `${agg.toUpperCase()} of ${xKey} (${numericValues.length} responses)`,
      totalRecords: filtered.length,
    };
  }

  // 2. Grouped Aggregation for Charts (Bar, Line, Area, Pie, Doughnut, Table)
  const groupMap = new Map<string, { count: number; sum: number; values: number[] }>();

  filtered.forEach((r) => {
    let groupKey = getVal(r, xKey);
    if (groupKey === undefined || groupKey === null || String(groupKey).trim() === "") {
      groupKey = "(Blank / None)";
    } else {
      groupKey = String(groupKey).trim();
    }

    if (!groupMap.has(groupKey)) {
      groupMap.set(groupKey, { count: 0, sum: 0, values: [] });
    }

    const group = groupMap.get(groupKey)!;
    group.count += 1;

    if (yKey) {
      const yValRaw = getVal(r, yKey);
      if (yValRaw !== undefined && yValRaw !== null && yValRaw !== "") {
        const num = typeof yValRaw === "number" ? yValRaw : parseFloat(String(yValRaw).replace(/[^0-9.-]+/g, ""));
        if (!isNaN(num)) {
          group.sum += num;
          group.values.push(num);
        }
      }
    }
  });

  const chartData = Array.from(groupMap.entries()).map(([name, data]) => {
    let value = data.count;

    if (yKey && data.values.length > 0) {
      if (agg === "sum") value = Math.round(data.sum * 10) / 10;
      else if (agg === "avg") value = Math.round((data.sum / data.values.length) * 10) / 10;
      else if (agg === "min") value = Math.min(...data.values);
      else if (agg === "max") value = Math.max(...data.values);
    }

    const percentage = filtered.length > 0 ? ((data.count / filtered.length) * 100).toFixed(1) : "0";

    return {
      name,
      value,
      count: data.count,
      percentage: `${percentage}%`,
    };
  });

  // Sort by value descending
  chartData.sort((a, b) => b.value - a.value);

  // Apply limit if specified (default top 12)
  const limit = widget.limit || 12;
  const slicedData = chartData.slice(0, limit);

  return {
    chartData: slicedData,
    totalRecords: filtered.length,
  };
}
