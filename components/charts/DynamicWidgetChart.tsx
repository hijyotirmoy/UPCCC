"use client";

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { BeneficiaryRecord, WidgetConfig } from "@/lib/types";
import { TrendingUp } from "lucide-react";

interface DynamicWidgetChartProps {
  config: WidgetConfig;
  records: BeneficiaryRecord[];
}

const COLOR_MAP: Record<string, { primary: string; secondary: string }> = {
  indigo: { primary: "#065fd4", secondary: "#3b82f6" },
  cyan: { primary: "#0284c7", secondary: "#38bdf8" },
  emerald: { primary: "#10b981", secondary: "#34d399" },
  amber: { primary: "#f59e0b", secondary: "#fbbf24" },
  rose: { primary: "#e11d48", secondary: "#fb7185" },
  purple: { primary: "#9333ea", secondary: "#c084fc" },
  multi: { primary: "#065fd4", secondary: "#38bdf8" },
};

const PALETTE = ["#065fd4", "#0284c7", "#10b981", "#f59e0b", "#9333ea", "#e11d48", "#14b8a6", "#ec4899"];

export const DynamicWidgetChart: React.FC<DynamicWidgetChartProps> = ({ config, records }) => {
  const filteredRecords = useMemo(() => {
    const safeRecords = Array.isArray(records) ? records : [];
    if (!config.filterField || !config.filterValue) return safeRecords;
    return safeRecords.filter((r) => String(r[config.filterField!]) === config.filterValue);
  }, [records, config.filterField, config.filterValue]);

  const aggregatedData = useMemo(() => {
    const dimField = config.dimensionField || "agentName";
    const metricField = config.metricField;
    const agg = config.aggregation || "count";

    const groups: Record<string, { sum: number; count: number; uniqueValues: Set<any> }> = {};

    filteredRecords.forEach((r) => {
      let key = String(r[dimField] || "Unspecified");
      if (dimField === "reasonForNotAvailing" && !r.reasonForNotAvailing) {
        key = "No Drop Reason";
      }

      if (!groups[key]) {
        groups[key] = { sum: 0, count: 0, uniqueValues: new Set() };
      }

      groups[key].count += 1;

      if (metricField) {
        const val = Number(r[metricField]);
        if (!isNaN(val)) {
          groups[key].sum += val;
        }
        groups[key].uniqueValues.add(r[metricField]);
      }
    });

    const result = Object.entries(groups).map(([dimension, stats]) => {
      let value = stats.count;
      if (metricField && agg === "sum") {
        value = stats.sum;
      } else if (metricField && agg === "avg") {
        value = stats.count > 0 ? Number((stats.sum / stats.count).toFixed(1)) : 0;
      } else if (metricField && agg === "unique_count") {
        value = stats.uniqueValues.size;
      }

      return {
        name: dimension,
        value,
        count: stats.count,
      };
    });

    return result.sort((a, b) => b.value - a.value).slice(0, 12);
  }, [filteredRecords, config.dimensionField, config.metricField, config.aggregation]);

  const colors = COLOR_MAP[config.colorScheme] || COLOR_MAP.indigo;

  const CustomChartTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 rounded-lg shadow-lg text-xs font-mono">
          <p className="font-semibold text-slate-900 dark:text-white mb-1 font-sans">{label || payload[0].payload.name}</p>
          <p className="text-[#065fd4] dark:text-indigo-400">
            {config.aggregation.toUpperCase()}: <strong className="text-slate-900 dark:text-white">{payload[0].value}</strong>
          </p>
        </div>
      );
    }
    return null;
  };

  // KPI Card
  if (config.type === "kpi") {
    let kpiValue = filteredRecords.length;
    let label = "Total Records";

    if (config.metricField) {
      if (config.aggregation === "sum") {
        kpiValue = filteredRecords.reduce((acc, r) => acc + (Number(r[config.metricField!]) || 0), 0);
        label = `Sum of ${String(config.metricField)}`;
      } else if (config.aggregation === "avg") {
        const sum = filteredRecords.reduce((acc, r) => acc + (Number(r[config.metricField!]) || 0), 0);
        kpiValue = filteredRecords.length > 0 ? Math.round(sum / filteredRecords.length) : 0;
        label = `Avg ${String(config.metricField)}`;
      }
    }

    return (
      <div className="flex flex-col justify-center h-full min-h-[130px] px-2">
        <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight font-mono">
          {kpiValue.toLocaleString()}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 mt-2 flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-[#065fd4] dark:text-indigo-400" />
          <span>
            {label} &bull; Dim: <strong className="text-slate-700 dark:text-slate-300">{String(config.dimensionField)}</strong>
          </span>
        </div>
      </div>
    );
  }

  // Table Widget
  if (config.type === "table") {
    return (
      <div className="overflow-x-auto max-h-60 scrollbar-thin">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-mono">
              <th className="pb-2">{String(config.dimensionField)}</th>
              <th className="pb-2 text-right">Value ({config.aggregation})</th>
              <th className="pb-2 text-right">Share %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
            {aggregatedData.map((row, i) => {
              const totalSum = aggregatedData.reduce((acc, r) => acc + r.value, 0) || 1;
              const pct = ((row.value / totalSum) * 100).toFixed(1);
              return (
                <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 text-slate-800 dark:text-slate-200 font-medium truncate max-w-[150px]">{row.name}</td>
                  <td className="py-2 text-right font-mono text-[#065fd4] dark:text-indigo-400 font-semibold">{row.value}</td>
                  <td className="py-2 text-right font-mono text-slate-500 dark:text-slate-400">{pct}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // Pie or Doughnut
  if (config.type === "pie" || config.type === "doughnut") {
    const isDoughnut = config.type === "doughnut";
    return (
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <PieChart>
            <Pie
              data={aggregatedData}
              cx="50%"
              cy="50%"
              innerRadius={isDoughnut ? 50 : 0}
              outerRadius={75}
              paddingAngle={isDoughnut ? 2 : 0}
              dataKey="value"
            >
              {aggregatedData.map((_, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={PALETTE[index % PALETTE.length]}
                  stroke="var(--bg-surface)"
                />
              ))}
            </Pie>
            <Tooltip content={<CustomChartTooltip />} />
            <Legend
              verticalAlign="bottom"
              wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Line Chart
  if (config.type === "line") {
    return (
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <LineChart data={aggregatedData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
            <XAxis
              dataKey="name"
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              angle={-20}
              textAnchor="end"
              interval={0}
            />
            <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
            <Tooltip content={<CustomChartTooltip />} />
            <Line
              type="monotone"
              dataKey="value"
              stroke={colors.primary}
              strokeWidth={2}
              dot={{ r: 3, fill: colors.primary }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Area Chart
  if (config.type === "area") {
    const gradientId = `grad_${config.id}`;
    return (
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <AreaChart data={aggregatedData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={colors.primary} stopOpacity={0.4} />
                <stop offset="95%" stopColor={colors.primary} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
            <XAxis
              dataKey="name"
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              angle={-20}
              textAnchor="end"
              interval={0}
            />
            <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
            <Tooltip content={<CustomChartTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke={colors.primary}
              strokeWidth={2}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Horizontal Bar
  if (config.type === "horizontal_bar") {
    return (
      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%" debounce={80}>
          <BarChart data={aggregatedData} layout="vertical" margin={{ top: 10, right: 20, left: 35, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" horizontal={false} />
            <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} />
            <YAxis
              type="category"
              dataKey="name"
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
            />
            <Tooltip content={<CustomChartTooltip />} cursor={false} />
            <Bar dataKey="value" fill={colors.primary} radius={[0, 4, 4, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Default: Vertical Bar
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%" debounce={80}>
        <BarChart data={aggregatedData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
          <XAxis
            dataKey="name"
            stroke="#64748b"
            fontSize={10}
            tickLine={false}
            angle={-20}
            textAnchor="end"
            interval={0}
          />
          <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
          <Tooltip content={<CustomChartTooltip />} cursor={false} />
          <Bar
            dataKey="value"
            fill={colors.primary}
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
