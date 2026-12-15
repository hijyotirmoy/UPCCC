"use client";

import React, { useMemo } from "react";
import { DashboardWidget, BeneficiaryRecord, WidgetWidth } from "@/lib/types";
import { computeWidgetData } from "@/lib/aiService";
import { GlassCard } from "@/components/ui/GlassCard";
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
  Tooltip,
} from "recharts";
import {
  BarChart3,
  LineChart as LineIcon,
  PieChart as PieIcon,
  Activity,
  Maximize2,
  Trash2,
  Edit3,
  MoveHorizontal,
  Table as TableIcon,
  Sparkles,
} from "lucide-react";

interface DynamicWidgetCardProps {
  widget: DashboardWidget;
  records: BeneficiaryRecord[];
  isEditable?: boolean;
  onEdit?: (widget: DashboardWidget) => void;
  onDelete?: (widgetId: string) => void;
  onChangeWidth?: (widgetId: string, width: WidgetWidth) => void;
}

const COLOR_MAP: Record<string, string[]> = {
  indigo: ["#4f46e5", "#6366f1", "#818cf8", "#a5b4fc", "#c7d2fe"],
  cyan: ["#06b6d4", "#22d3ee", "#67e8f9", "#a5f3fc", "#cffafe"],
  emerald: ["#10b981", "#34d399", "#6ee7b7", "#a7f3d0", "#d1fae5"],
  amber: ["#f59e0b", "#fbbf24", "#fcd34d", "#fde68a", "#fef3c7"],
  rose: ["#f43f5e", "#fb7185", "#fda4af", "#fecdd3", "#ffe4e6"],
  purple: ["#9333ea", "#a855f7", "#c084fc", "#e9d5ff", "#f3e8ff"],
  multi: ["#3b82f6", "#10b981", "#f59e0b", "#f97316", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899"],
};

export const DynamicWidgetCard: React.FC<DynamicWidgetCardProps> = ({
  widget,
  records,
  isEditable = false,
  onEdit,
  onDelete,
  onChangeWidth,
}) => {
  const { chartData, kpiValue, kpiSubtext, totalRecords } = useMemo(() => {
    return computeWidgetData(widget, records);
  }, [widget, records]);

  const colors = COLOR_MAP[widget.colorScheme] || COLOR_MAP.indigo;

  // Grid column span mapping
  const widthColSpan = useMemo(() => {
    switch (widget.width) {
      case "third":
        return "col-span-12 lg:col-span-4";
      case "half":
        return "col-span-12 lg:col-span-6";
      case "two-thirds":
        return "col-span-12 lg:col-span-8";
      case "full":
      default:
        return "col-span-12";
    }
  }, [widget.width]);

  const cycleWidth = () => {
    if (!onChangeWidth) return;
    const widths: WidgetWidth[] = ["third", "half", "two-thirds", "full"];
    const currIdx = widths.indexOf(widget.width || "half");
    const nextWidth = widths[(currIdx + 1) % widths.length];
    onChangeWidth(widget.id, nextWidth);
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white text-xs p-2.5 rounded-xl shadow-xl border border-slate-700 space-y-1">
          <p className="font-bold text-slate-200">{data.name}</p>
          <p className="font-mono">
            Value: <span className="font-bold text-emerald-400">{data.value?.toLocaleString("en-IN")}</span>
          </p>
          {data.percentage && <p className="text-[10px] text-slate-400">Share: {data.percentage}</p>}
        </div>
      );
    }
    return null;
  };

  return (
    <div className={widthColSpan}>
      <div className="p-5 rounded-2xl flex flex-col justify-between h-full bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-sm relative group transition-all">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {widget.title}
              </h3>
              {widget.aiPrompt && (
                <span className="p-1 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 shrink-0" title="AI Generated Widget">
                  <Sparkles className="w-3 h-3" />
                </span>
              )}
            </div>
            {widget.description && (
              <p className="text-xs text-slate-500 truncate">{widget.description}</p>
            )}
            <div className="flex items-center gap-1.5 pt-0.5 text-[10px] font-mono text-slate-400">
              <span className="px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 uppercase font-semibold">
                {widget.aggregation}
              </span>
              {widget.xAxisKey && <span>• {widget.xAxisKey}</span>}
              {widget.yAxisKey && <span>• {widget.yAxisKey}</span>}
            </div>
          </div>

          {/* Action Toolbar (Visible on hover or edit mode) */}
          {isEditable && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={cycleWidth}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title={`Current width: ${widget.width}. Click to resize`}
              >
                <MoveHorizontal className="w-3.5 h-3.5" />
              </button>
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(widget)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#065fd4] hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Edit Widget"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(widget.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  title="Delete Widget"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* 1. KPI Card View */}
        {widget.chartType === "kpi" && (
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-1">
            <p className="text-3xl sm:text-4xl font-black font-mono text-slate-900 dark:text-white tracking-tight">
              {kpiValue}
            </p>
            {kpiSubtext && (
              <p className="text-xs font-semibold text-slate-500">{kpiSubtext}</p>
            )}
          </div>
        )}

        {/* 2. Bar Chart View */}
        {widget.chartType === "bar" && (
          <div className="h-56 sm:h-64 w-full pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    tickLine={false}
                    axisLine={{ stroke: "#cbd5e1" }}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data to display
              </div>
            )}
          </div>
        )}

        {/* 3. Horizontal Bar Chart View */}
        {widget.chartType === "horizontal_bar" && (
          <div className="h-56 sm:h-64 w-full pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                  <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    width={80}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                    {chartData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data to display
              </div>
            )}
          </div>
        )}

        {/* 4. Line Chart View */}
        {widget.chartType === "line" && (
          <div className="h-56 sm:h-64 w-full pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 15, left: -20, bottom: 25 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={colors[0]}
                    strokeWidth={3}
                    dot={{ fill: colors[0], r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data to display
              </div>
            )}
          </div>
        )}

        {/* 5. Area Chart View */}
        {widget.chartType === "area" && (
          <div className="h-56 sm:h-64 w-full pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 15, left: -20, bottom: 25 }}>
                  <defs>
                    <linearGradient id={`gradient-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={colors[0]} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={colors[0]} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={colors[0]}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill={`url(#gradient-${widget.id})`}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data to display
              </div>
            )}
          </div>
        )}

        {/* 6. Pie / Doughnut Chart View */}
        {(widget.chartType === "pie" || widget.chartType === "doughnut") && (
          <div className="h-56 sm:h-64 w-full flex items-center justify-center pt-2">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={widget.chartType === "doughnut" ? 45 : 0}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {chartData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data to display
              </div>
            )}
          </div>
        )}

        {/* 7. Mini Pivot Table View */}
        {widget.chartType === "table" && (
          <div className="max-h-60 overflow-y-auto scrollbar-thin pt-2">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-2">{widget.xAxisKey || "Category"}</th>
                  <th className="p-2 text-right">Value</th>
                  <th className="p-2 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                {chartData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-850">
                    <td className="p-2 font-sans font-medium text-slate-900 dark:text-white">
                      {row.name}
                    </td>
                    <td className="p-2 text-right font-bold text-slate-800 dark:text-slate-200">
                      {row.value?.toLocaleString("en-IN")}
                    </td>
                    <td className="p-2 text-right text-slate-500 text-[11px]">{row.percentage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
