"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  BeneficiaryRecord,
  SurveyDataset,
  SurveyFolder,
  CustomDashboard,
  DashboardWidget,
  WidgetWidth,
  AggregationType,
} from "@/lib/types";
import {
  fetchFolders,
  fetchSurveyDatasets,
  fetchBeneficiaryRecords,
  fetchCustomDashboards,
  saveCustomDashboard,
  deleteCustomDashboard,
  getPublicDefaultDashboardId,
  setPublicDefaultDashboardId,
} from "@/lib/firestoreService";
import { generateChartFromPrompt, generateSmartSuggestions } from "@/lib/aiService";
import { DynamicWidgetCard } from "@/components/studio/DynamicWidgetCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  Sparkles,
  Plus,
  Save,
  Trash2,
  Folder,
  FileSpreadsheet,
  Layers,
  LayoutGrid,
  Globe,
  Sliders,
  Check,
  RotateCcw,
  BarChart3,
  PieChart,
  LineChart,
  Activity,
  Table as TableIcon,
  X,
  ChevronDown,
  ExternalLink,
  Key,
  ShieldCheck,
} from "lucide-react";
import confetti from "canvas-confetti";

export const DashboardStudio: React.FC = () => {
  const [folders, setFolders] = useState<SurveyFolder[]>([]);
  const [datasets, setDatasets] = useState<SurveyDataset[]>([]);
  const [allRecords, setAllRecords] = useState<BeneficiaryRecord[]>([]);
  const [dashboards, setDashboards] = useState<CustomDashboard[]>([]);
  const [activeDashboardId, setActiveDashboardId] = useState<string>("new");
  const [publicDashboardId, setPublicDashboardId] = useState<string | null>(null);

  // Selected Scope for Builder
  const [selectedFolderId, setSelectedFolderId] = useState<string>("all");
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>("all");

  // Active Dashboard Form
  const [dashboardName, setDashboardName] = useState("Custom Analytics Dashboard");
  const [dashboardDesc, setDashboardDesc] = useState("");
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]);

  // AI Prompt State
  const [aiPromptInput, setAiPromptInput] = useState("");
  const [groqApiKey, setGroqApiKey] = useState("");
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  // Widget Modal State (Add / Edit)
  const [showWidgetModal, setShowWidgetModal] = useState(false);
  const [editingWidget, setEditingWidget] = useState<DashboardWidget | null>(null);
  const [widgetForm, setWidgetForm] = useState<{
    title: string;
    description: string;
    chartType: DashboardWidget["chartType"];
    xAxisKey: string;
    yAxisKey: string;
    aggregation: AggregationType;
    width: WidgetWidth;
    colorScheme: DashboardWidget["colorScheme"];
  }>({
    title: "",
    description: "",
    chartType: "bar",
    xAxisKey: "",
    yAxisKey: "",
    aggregation: "count",
    width: "half",
    colorScheme: "indigo",
  });

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Load initial data
  const loadStudioData = async () => {
    const [fList, dList, rList, dashList, pubId] = await Promise.all([
      fetchFolders(),
      fetchSurveyDatasets(),
      fetchBeneficiaryRecords(),
      fetchCustomDashboards(),
      getPublicDefaultDashboardId(),
    ]);

    setFolders(fList);
    setDatasets(dList);
    setAllRecords(rList);
    setDashboards(dashList);
    setPublicDashboardId(pubId);

    // If existing dashboards exist, select the first one
    if (dashList.length > 0 && activeDashboardId === "new") {
      loadDashboardIntoEditor(dashList[0]);
    }
  };

  useEffect(() => {
    loadStudioData();

    // Check saved Groq Key in localStorage
    try {
      const savedKey = localStorage.getItem("ekms_groq_api_key");
      if (savedKey) setGroqApiKey(savedKey);
    } catch {}
  }, []);

  const loadDashboardIntoEditor = (dash: CustomDashboard) => {
    setActiveDashboardId(dash.id);
    setDashboardName(dash.name);
    setDashboardDesc(dash.description || "");
    setWidgets(dash.widgets || []);
    if (dash.folderId) setSelectedFolderId(dash.folderId);
    if (dash.datasetId) setSelectedDatasetId(dash.datasetId);
  };

  // Filter records based on selected folder & dataset
  const scopedRecords = useMemo(() => {
    let list = allRecords;
    if (selectedFolderId !== "all") {
      list = list.filter(
        (r) => r.folderId === selectedFolderId || (!r.folderId && selectedFolderId === "folder_default")
      );
    }
    if (selectedDatasetId !== "all") {
      list = list.filter((r) => r.uploadId === selectedDatasetId);
    }
    return list;
  }, [allRecords, selectedFolderId, selectedDatasetId]);

  // Extract all available columns from scoped records
  const availableColumns = useMemo(() => {
    const headerSet = new Set<string>();
    scopedRecords.slice(0, 50).forEach((r) => {
      if (r.rawRow) {
        Object.keys(r.rawRow).forEach((k) => {
          if (k.trim()) headerSet.add(k);
        });
      }
    });

    if (headerSet.size === 0) {
      return ["beneficiaryName", "agentName", "callStatus", "willingness", "slotConfirmed", "callDurationSeconds", "callDate", "district"];
    }

    return Array.from(headerSet);
  }, [scopedRecords]);

  // Smart Pre-built Suggestions
  const smartSuggestions = useMemo(() => {
    return generateSmartSuggestions(availableColumns);
  }, [availableColumns]);

  // Handle AI Chart Generation
  const handleGenerateAiChart = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!aiPromptInput.trim() || availableColumns.length === 0) return;

    setIsGeneratingAi(true);
    try {
      const generated = await generateChartFromPrompt(
        aiPromptInput.trim(),
        availableColumns,
        {},
        groqApiKey
      );

      setWidgets((prev) => [...prev, generated]);
      setAiPromptInput("");
      try {
        confetti({ particleCount: 40, spread: 50, origin: { y: 0.7 } });
      } catch (err) {}
    } catch (err) {
      console.error("AI Generation error:", err);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Add Smart Suggestion directly
  const handleAddSuggestion = (s: any) => {
    const newWidget: DashboardWidget = {
      id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: s.title,
      description: s.description,
      chartType: s.chartType,
      xAxisKey: s.xAxisKey,
      yAxisKey: s.yAxisKey,
      aggregation: s.aggregation,
      width: s.width,
      colorScheme: s.colorScheme,
    };
    setWidgets((prev) => [...prev, newWidget]);
  };

  // Open Widget Config Modal (for custom creation or editing)
  const handleOpenWidgetModal = (w?: DashboardWidget) => {
    if (w) {
      setEditingWidget(w);
      setWidgetForm({
        title: w.title,
        description: w.description || "",
        chartType: w.chartType,
        xAxisKey: w.xAxisKey || availableColumns[0] || "",
        yAxisKey: w.yAxisKey || "",
        aggregation: w.aggregation || "count",
        width: w.width || "half",
        colorScheme: w.colorScheme || "indigo",
      });
    } else {
      setEditingWidget(null);
      setWidgetForm({
        title: `Chart #${widgets.length + 1}`,
        description: "",
        chartType: "bar",
        xAxisKey: availableColumns[0] || "",
        yAxisKey: "",
        aggregation: "count",
        width: "half",
        colorScheme: "indigo",
      });
    }
    setShowWidgetModal(true);
  };

  const handleSaveWidget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!widgetForm.title.trim()) return;

    if (editingWidget) {
      // Edit existing
      setWidgets((prev) =>
        prev.map((w) =>
          w.id === editingWidget.id
            ? {
                ...w,
                ...widgetForm,
                yAxisKey: widgetForm.yAxisKey || undefined,
              }
            : w
        )
      );
    } else {
      // Add new
      const newWidget: DashboardWidget = {
        id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        ...widgetForm,
        yAxisKey: widgetForm.yAxisKey || undefined,
      };
      setWidgets((prev) => [...prev, newWidget]);
    }

    setShowWidgetModal(false);
    setEditingWidget(null);
  };

  const handleDeleteWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
  };

  const handleChangeWidgetWidth = (id: string, width: WidgetWidth) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, width } : w)));
  };

  // Save Dashboard
  const handleSaveDashboard = async () => {
    setIsSaving(true);
    setSaveSuccess(false);

    const targetFolder = folders.find((f) => f.id === selectedFolderId);
    const targetDataset = datasets.find((d) => d.id === selectedDatasetId);

    const dashboardId =
      activeDashboardId !== "new"
        ? activeDashboardId
        : `dash_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newDash: CustomDashboard = {
      id: dashboardId,
      name: dashboardName.trim() || "Untitled Dashboard",
      description: dashboardDesc.trim(),
      folderId: selectedFolderId !== "all" ? selectedFolderId : undefined,
      folderName: targetFolder ? targetFolder.name : "All Folders",
      datasetId: selectedDatasetId !== "all" ? selectedDatasetId : undefined,
      datasetName: targetDataset ? targetDataset.fileName : "All Sheets",
      isPublicDefault: publicDashboardId === dashboardId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      widgets,
    };

    try {
      await saveCustomDashboard(newDash);
      setActiveDashboardId(dashboardId);
      await loadStudioData();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublicDefault = async () => {
    const newPubId = publicDashboardId === activeDashboardId ? null : activeDashboardId;
    setPublicDashboardId(newPubId);
    await setPublicDefaultDashboardId(newPubId);
  };

  const handleDeleteDashboard = () => {
    if (activeDashboardId === "new") return;
    setShowDeleteModal(true);
  };

  const handleConfirmDeleteDashboard = async () => {
    if (activeDashboardId === "new") return;
    await deleteCustomDashboard(activeDashboardId);
    setActiveDashboardId("new");
    setDashboardName("New Custom Dashboard");
    setDashboardDesc("");
    setWidgets([]);
    await loadStudioData();
    setShowDeleteModal(false);
  };

  const handleStartNewDashboard = () => {
    setActiveDashboardId("new");
    setDashboardName("New Custom Dashboard");
    setDashboardDesc("");
    setWidgets([]);
  };

  const handleSaveApiKey = (key: string) => {
    setGroqApiKey(key.trim());
    try {
      localStorage.setItem("ekms_groq_api_key", key.trim());
    } catch {}
    setShowApiKeyModal(false);
  };

  const isCurrentPublic = activeDashboardId !== "new" && publicDashboardId === activeDashboardId;

  return (
    <div className="space-y-6">
      {/* 1. Top Dashboard Studio Header & Dashboard Switcher */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-xs">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                AI Dashboard Studio (Excel & PowerBI Builder)
              </h2>
              {isCurrentPublic && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-1">
                  <Globe className="w-3 h-3" />
                  Public Homepage
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Create, customize, drag, resize, and publish custom visual dashboards for any dataset
            </p>
          </div>
        </div>

        {/* Dashboard Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Dashboard Selector */}
          <select
            value={activeDashboardId}
            onChange={(e) => {
              if (e.target.value === "new") {
                handleStartNewDashboard();
              } else {
                const found = dashboards.find((d) => d.id === e.target.value);
                if (found) loadDashboardIntoEditor(found);
              }
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
          >
            <option value="new">+ Create New Dashboard</option>
            {dashboards.map((d) => (
              <option key={d.id} value={d.id}>
                📊 {d.name} ({d.widgets?.length || 0} charts)
              </option>
            ))}
          </select>

          {activeDashboardId !== "new" && (
            <button
              type="button"
              onClick={handleTogglePublicDefault}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                isCurrentPublic
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 border border-slate-300 dark:border-slate-700"
              }`}
              title="When enabled, unauthenticated guest visitors will see this dashboard on the home page"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isCurrentPublic ? "Public Active" : "Set as Public"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveDashboard}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {saveSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saveSuccess ? "Saved!" : "Save Dashboard"}</span>
          </button>

          {activeDashboardId !== "new" && (
            <button
              type="button"
              onClick={handleDeleteDashboard}
              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-900/40 cursor-pointer"
              title="Delete this dashboard"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Data Scope & AI Assistant Prompt Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-sm space-y-4">
        {/* Row 1: Source Folder & Dataset Picker */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            {/* Folder Selector */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
              <Folder className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[11px] font-bold text-slate-500">Folder:</span>
              <select
                value={selectedFolderId}
                onChange={(e) => {
                  setSelectedFolderId(e.target.value);
                  setSelectedDatasetId("all");
                }}
                className="bg-transparent font-bold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Folders</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Dataset Selector */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-[11px] font-bold text-slate-500">Sheet:</span>
              <select
                value={selectedDatasetId}
                onChange={(e) => setSelectedDatasetId(e.target.value)}
                className="bg-transparent font-bold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer max-w-[180px] truncate"
              >
                <option value="all">All Sheets</option>
                {datasets
                  .filter((d) => selectedFolderId === "all" || d.folderId === selectedFolderId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fileName}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowApiKeyModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/50 hover:bg-purple-100 transition-colors cursor-pointer"
              title="Configure Groq Free API Key for AI"
            >
              <Key className="w-3 h-3" />
              <span>{groqApiKey ? "Groq LLM Active" : "Set Free Groq Key"}</span>
            </button>
          </div>
        </div>

        {/* Row 2: AI Natural Language Prompt Input Bar */}
        <form onSubmit={handleGenerateAiChart} className="flex flex-col sm:flex-row items-center gap-2">
          <div className="relative flex-1 w-full">
            <Sparkles className="w-4 h-4 text-purple-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={aiPromptInput}
              onChange={(e) => setAiPromptInput(e.target.value)}
              placeholder="Ask AI to create any chart: e.g. 'Compare willingness by agent', 'Show total expenses by category'..."
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border-2 border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:border-purple-600 font-semibold shadow-2xs placeholder-slate-400"
            />
          </div>

          <button
            type="submit"
            disabled={isGeneratingAi || !aiPromptInput.trim()}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isGeneratingAi ? "Generating Chart..." : "Generate with AI"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenWidgetModal()}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Manual Chart</span>
          </button>
        </form>

        {/* Row 3: Quick 1-Click AI Suggestions */}
        {smartSuggestions.length > 0 && (
          <div className="pt-2 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-bold text-slate-400 shrink-0">Quick AI Suggestions:</span>
            {smartSuggestions.slice(0, 4).map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAddSuggestion(s)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-slate-700 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 text-[11px] font-semibold transition-colors flex items-center gap-1 shrink-0 border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-purple-500" />
                <span>{s.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Dashboard Canvas Title & Details */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div className="space-y-1 flex-1 max-w-lg">
          <input
            type="text"
            value={dashboardName}
            onChange={(e) => setDashboardName(e.target.value)}
            placeholder="Enter Dashboard Title..."
            className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:border-[#065fd4] focus:outline-hidden w-full"
          />
          <input
            type="text"
            value={dashboardDesc}
            onChange={(e) => setDashboardDesc(e.target.value)}
            placeholder="Add an optional subtitle or dashboard description..."
            className="text-xs text-slate-500 bg-transparent focus:outline-hidden w-full"
          />
        </div>

        <div className="text-xs font-mono text-slate-400 shrink-0">
          <span>{widgets.length} Charts / Widgets</span> • <span>{scopedRecords.length} Active Records</span>
        </div>
      </div>

      {/* 4. Resizable Multi-Column Widgets Grid */}
      {widgets.length === 0 ? (
        <GlassCard className="p-12 text-center space-y-4 border-2 border-dashed border-slate-300 dark:border-slate-700">
          <div className="w-14 h-14 rounded-3xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto">
            <LayoutGrid className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Your Dashboard Canvas is Empty</h3>
            <p className="text-xs text-slate-500">
              Type a prompt in the AI search bar above or click <strong>"Add Manual Chart"</strong> to build your custom business intelligence dashboard.
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenWidgetModal()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#065fd4] text-white cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Your First Chart</span>
            </button>
          </div>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {widgets.map((widget) => (
            <DynamicWidgetCard
              key={widget.id}
              widget={widget}
              records={scopedRecords}
              isEditable={true}
              onEdit={handleOpenWidgetModal}
              onDelete={handleDeleteWidget}
              onChangeWidth={handleChangeWidgetWidth}
            />
          ))}
        </div>
      )}

      {/* 5. Custom Chart Creator / Editor Modal */}
      {showWidgetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-xl shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#065fd4]" />
                {editingWidget ? "Edit Chart Configuration" : "Create Custom Chart"}
              </h3>
              <button
                type="button"
                onClick={() => setShowWidgetModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWidget} className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
              {/* Title & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Chart Title
                  </label>
                  <input
                    type="text"
                    value={widgetForm.title}
                    onChange={(e) => setWidgetForm({ ...widgetForm, title: e.target.value })}
                    placeholder="e.g. Call Conversion by Telecaller"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    value={widgetForm.description}
                    onChange={(e) => setWidgetForm({ ...widgetForm, description: e.target.value })}
                    placeholder="e.g. Total booked check-ups"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>
              </div>

              {/* Chart Type Picker */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Select Visual Chart Type
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {[
                    { type: "bar", label: "Bar Chart", icon: BarChart3 },
                    { type: "horizontal_bar", label: "Horizontal Bar", icon: BarChart3 },
                    { type: "line", label: "Line Chart", icon: LineChart },
                    { type: "area", label: "Area Chart", icon: Activity },
                    { type: "pie", label: "Pie Chart", icon: PieChart },
                    { type: "doughnut", label: "Donut Chart", icon: PieChart },
                    { type: "kpi", label: "KPI Number", icon: Activity },
                    { type: "table", label: "Pivot Table", icon: TableIcon },
                  ].map((item) => {
                    const isSelected = widgetForm.chartType === item.type;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => setWidgetForm({ ...widgetForm, chartType: item.type as any })}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                          isSelected
                            ? "bg-blue-50 dark:bg-indigo-950 border-[#065fd4] text-[#065fd4] dark:text-indigo-400 font-bold shadow-2xs"
                            : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[11px]">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dimension (X-Axis) & Metric (Y-Axis) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Grouping Column (X-Axis / Category)
                  </label>
                  <select
                    value={widgetForm.xAxisKey}
                    onChange={(e) => setWidgetForm({ ...widgetForm, xAxisKey: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
                  >
                    {availableColumns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Aggregation Function
                  </label>
                  <select
                    value={widgetForm.aggregation}
                    onChange={(e) => setWidgetForm({ ...widgetForm, aggregation: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
                  >
                    <option value="count">Count Records (Frequency)</option>
                    <option value="sum">Sum of Values</option>
                    <option value="avg">Average (Mean)</option>
                    <option value="min">Minimum Value</option>
                    <option value="max">Maximum Value</option>
                  </select>
                </div>
              </div>

              {/* Metric Column if not count */}
              {widgetForm.aggregation !== "count" && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Value Column (Numeric Metric)
                  </label>
                  <select
                    value={widgetForm.yAxisKey}
                    onChange={(e) => setWidgetForm({ ...widgetForm, yAxisKey: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
                  >
                    <option value="">-- Choose Numeric Column --</option>
                    {availableColumns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Card Width & Color Scheme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Card Width
                  </label>
                  <select
                    value={widgetForm.width}
                    onChange={(e) => setWidgetForm({ ...widgetForm, width: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
                  >
                    <option value="third">1/3 Width (33% - Compact)</option>
                    <option value="half">1/2 Width (50% - Standard)</option>
                    <option value="two-thirds">2/3 Width (66% - Wide)</option>
                    <option value="full">Full Width (100% - Hero)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Color Palette
                  </label>
                  <select
                    value={widgetForm.colorScheme}
                    onChange={(e) => setWidgetForm({ ...widgetForm, colorScheme: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
                  >
                    <option value="indigo">Indigo / Blue</option>
                    <option value="cyan">Cyan / Sky</option>
                    <option value="emerald">Emerald / Green</option>
                    <option value="amber">Amber / Gold</option>
                    <option value="rose">Rose / Coral</option>
                    <option value="purple">Purple / Violet</option>
                    <option value="multi">Multi-Color Rainbow</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWidgetModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white cursor-pointer shadow-xs"
                >
                  {editingWidget ? "Update Chart" : "Add to Dashboard"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Groq Free API Key Modal */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Key className="w-5 h-5 text-purple-600" />
                Free Groq LLM API Key
              </h3>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-500 leading-relaxed">
                Connect your free <strong>Groq API Key</strong> to enable lightning-fast Llama-3.3 70B AI chart reasoning and automated multi-column visualizations.
              </p>
              <input
                type="password"
                defaultValue={groqApiKey}
                id="groqKeyInput"
                placeholder="gsk_..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-purple-500"
              />
              <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[11px] space-y-1">
                <p className="font-bold">How to get a free key?</p>
                <p>1. Sign in at <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="underline font-bold">console.groq.com/keys</a></p>
                <p>2. Create a free API key and paste it here.</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const input = document.getElementById("groqKeyInput") as HTMLInputElement;
                  if (input) handleSaveApiKey(input.value);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white cursor-pointer shadow-xs"
              >
                Save API Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modern Confirm Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        title="Delete Custom Dashboard"
        message="Are you sure you want to permanently delete this custom dashboard? This action cannot be undone."
        confirmText="Delete Dashboard"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleConfirmDeleteDashboard}
        onCancel={() => setShowDeleteModal(false)}
      />
    </div>
  );
};
