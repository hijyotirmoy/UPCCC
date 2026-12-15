"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { BeneficiaryRecord } from "@/lib/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { deleteBeneficiaryRecord, clearAllDatabase } from "@/lib/firestoreService";
import {
  Search,
  Download,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Database,
  Trash2,
  Check,
  Filter,
  Plus,
  X,
  ListFilter,
  Table,
  CheckSquare,
  Square,
} from "lucide-react";

export interface ColumnFilterRule {
  id: string;
  column: string;
  operator: "equals" | "contains" | "not_equals" | "not_contains" | "starts_with";
  value: string;
}

interface BeneficiaryTableProps {
  records: BeneficiaryRecord[];
  initialSearch?: string;
  onRefresh?: () => void;
}

export const BeneficiaryTable: React.FC<BeneficiaryTableProps> = ({
  records,
  initialSearch = "",
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [agentFilter, setAgentFilter] = useState<string>("all");

  // Multi-Select Column Values Filter: Map column name -> array of selected checked values
  const [columnMultiFilters, setColumnMultiFilters] = useState<Record<string, string[]>>({});
  
  // Custom Dynamic Column Filter Rules (from modal)
  const [columnFilters, setColumnFilters] = useState<ColumnFilterRule[]>([]);
  const [showAddFilterModal, setShowAddFilterModal] = useState(false);
  const [newFilterCol, setNewFilterCol] = useState<string>("");
  const [newFilterOp, setNewFilterOp] = useState<ColumnFilterRule["operator"]>("contains");
  const [newFilterVal, setNewFilterVal] = useState<string>("");

  // Column Header Multi-Select Dropdown State
  const [activeHeaderDropdown, setActiveHeaderDropdown] = useState<string | null>(null);
  const [headerSearchTerm, setHeaderSearchTerm] = useState<string>("");
  const [draftCheckedValues, setDraftCheckedValues] = useState<string[]>([]);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [showColumnManager, setShowColumnManager] = useState(false);

  // Deletion states
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);
  const [isClearingAll, setIsClearingAll] = useState(false);

  // Dynamically extract ALL unique original column headers from the records
  const allAvailableHeaders = useMemo(() => {
    const headerSet = new Set<string>();
    records.forEach((r) => {
      if (r.rawRow) {
        Object.keys(r.rawRow).forEach((key) => headerSet.add(key));
      }
    });

    if (headerSet.size === 0) {
      return [
        "Agent Name",
        "IP Name",
        "Contact Number",
        "Call Status",
        "Would you be interested in visiting ESIC Hospital, Tinsukia for this free preventive check-up?",
        "If Yes, The desk is open Mon–Fri, 9 AM–12 PM. Which Date/day this week or next suits you best?",
        "If Not interested, May I know the reason for not taking advantage of this free check-up?",
        "District",
        "Call Date",
        "Talktime (Seconds)",
      ];
    }
    return Array.from(headerSet);
  }, [records]);

  // Selected visible columns (default to top 8)
  const [visibleHeaders, setVisibleHeaders] = useState<string[]>([]);

  useEffect(() => {
    if (allAvailableHeaders.length > 0 && visibleHeaders.length === 0) {
      setVisibleHeaders(allAvailableHeaders.slice(0, 8));
      if (!newFilterCol) {
        setNewFilterCol(allAvailableHeaders[0]);
      }
    }
  }, [allAvailableHeaders, visibleHeaders.length, newFilterCol]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setActiveHeaderDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleHeaderVisibility = (header: string) => {
    if (visibleHeaders.includes(header)) {
      if (visibleHeaders.length > 1) {
        setVisibleHeaders(visibleHeaders.filter((h) => h !== header));
      }
    } else {
      setVisibleHeaders([...visibleHeaders, header]);
    }
  };

  const selectAllHeaders = () => setVisibleHeaders(allAvailableHeaders);
  const resetDefaultHeaders = () => setVisibleHeaders(allAvailableHeaders.slice(0, 8));

  // Unique agents for dropdown strictly from uploaded records
  const uniqueAgents = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.agentName) set.add(r.agentName);
    });
    return Array.from(set).sort();
  }, [records]);

  // Helper to extract unique values and counts for any specific column
  const getColumnValueStats = (colName: string): { value: string; count: number }[] => {
    const countMap: Record<string, number> = {};
    records.forEach((r) => {
      const val = r.rawRow?.[colName] ?? (r as any)[colName];
      const strVal = val !== undefined && val !== null && String(val).trim() !== "" ? String(val).trim() : "(Empty)";
      countMap[strVal] = (countMap[strVal] || 0) + 1;
    });

    return Object.entries(countMap)
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  };

  // Open Header Dropdown with pre-selected values
  const handleOpenHeaderDropdown = (colName: string) => {
    if (activeHeaderDropdown === colName) {
      setActiveHeaderDropdown(null);
      return;
    }
    setActiveHeaderDropdown(colName);
    setHeaderSearchTerm("");
    const existing = columnMultiFilters[colName];
    if (existing && existing.length > 0) {
      setDraftCheckedValues([...existing]);
    } else {
      // Default all checked
      const allVals = getColumnValueStats(colName).map((s) => s.value);
      setDraftCheckedValues(allVals);
    }
  };

  // Toggle individual value checkbox
  const handleToggleValueCheckbox = (val: string) => {
    setDraftCheckedValues((prev) =>
      prev.includes(val) ? prev.filter((v) => v !== val) : [...prev, val]
    );
  };

  // Apply Multi-Select Filter from Header Dropdown
  const handleApplyHeaderMultiFilter = (colName: string) => {
    const allVals = getColumnValueStats(colName).map((s) => s.value);
    
    // If all are selected, remove the filter for this column
    if (draftCheckedValues.length === allVals.length || draftCheckedValues.length === 0) {
      setColumnMultiFilters((prev) => {
        const next = { ...prev };
        delete next[colName];
        return next;
      });
    } else {
      setColumnMultiFilters((prev) => ({
        ...prev,
        [colName]: draftCheckedValues,
      }));
    }

    setActiveHeaderDropdown(null);
    setCurrentPage(1);
  };

  // Clear single column multi-filter
  const handleClearSingleColumnMultiFilter = (colName: string) => {
    setColumnMultiFilters((prev) => {
      const next = { ...prev };
      delete next[colName];
      return next;
    });
    setActiveHeaderDropdown(null);
    setCurrentPage(1);
  };

  // Add a rule from modal
  const handleAddColumnFilter = () => {
    if (!newFilterCol || !newFilterVal.trim()) return;
    const newRule: ColumnFilterRule = {
      id: `filter_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      column: newFilterCol,
      operator: newFilterOp,
      value: newFilterVal.trim(),
    };
    setColumnFilters((prev) => [...prev, newRule]);
    setNewFilterVal("");
    setShowAddFilterModal(false);
    setCurrentPage(1);
  };

  const handleRemoveColumnRule = (id: string) => {
    setColumnFilters((prev) => prev.filter((f) => f.id !== id));
    setCurrentPage(1);
  };

  const handleClearAllFilters = () => {
    setSearchTerm("");
    setAgentFilter("all");
    setColumnFilters([]);
    setColumnMultiFilters({});
    setCurrentPage(1);
  };

  // Multi-Condition Filter Evaluation
  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      // 1. Search Query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const rowString = rec.rawRow ? Object.values(rec.rawRow).join(" ").toLowerCase() : "";
        const matchesStandard =
          rec.beneficiaryName.toLowerCase().includes(q) ||
          rec.phone.includes(q) ||
          rec.agentName.toLowerCase().includes(q) ||
          rec.district.toLowerCase().includes(q) ||
          (rec.reasonForNotAvailing && rec.reasonForNotAvailing.toLowerCase().includes(q));

        if (!matchesStandard && !rowString.includes(q)) return false;
      }

      // 2. Agent Filter
      if (agentFilter !== "all" && rec.agentName !== agentFilter) {
        return false;
      }

      // 3. Column Header Multi-Select Filter Checkboxes
      for (const [colName, selectedVals] of Object.entries(columnMultiFilters)) {
        if (!selectedVals || selectedVals.length === 0) continue;
        const cellRaw = rec.rawRow?.[colName] ?? (rec as any)[colName];
        const strVal = cellRaw !== undefined && cellRaw !== null && String(cellRaw).trim() !== "" ? String(cellRaw).trim() : "(Empty)";
        if (!selectedVals.includes(strVal)) return false;
      }

      // 4. Custom Column-Level Filter Rules
      for (const rule of columnFilters) {
        if (!rule.value) continue;
        const cellRaw = rec.rawRow?.[rule.column] ?? (rec as any)[rule.column] ?? "";
        const targetVal = String(cellRaw).trim().toLowerCase();
        const filterVal = rule.value.trim().toLowerCase();

        if (rule.operator === "equals" && targetVal !== filterVal) return false;
        if (rule.operator === "contains" && !targetVal.includes(filterVal)) return false;
        if (rule.operator === "not_equals" && targetVal === filterVal) return false;
        if (rule.operator === "not_contains" && targetVal.includes(filterVal)) return false;
        if (rule.operator === "starts_with" && !targetVal.startsWith(filterVal)) return false;
      }

      return true;
    });
  }, [records, searchTerm, agentFilter, columnMultiFilters, columnFilters]);

  const hasAnyFilterActive =
    searchTerm.trim() !== "" ||
    agentFilter !== "all" ||
    columnFilters.length > 0 ||
    Object.keys(columnMultiFilters).length > 0;

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // Export to Excel
  const handleExportExcel = () => {
    const exportData = filteredRecords.map((r) => {
      if (r.rawRow) return r.rawRow;
      return {
        "Beneficiary Name": r.beneficiaryName,
        "Contact Number": r.phone,
        "Agent Name": r.agentName,
        "Call Status": r.callStatus,
        "Willingness": r.willingness,
        "Slot Confirmed": r.slotConfirmed,
        "Preferred Date": r.preferredSlotDate || "-",
        "Drop Reason": r.reasonForNotAvailing || "-",
        "District": r.district,
        "Call Date": r.callDate,
        "Talktime (Sec)": r.callDurationSeconds,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Beneficiary_Survey");
    XLSX.writeFile(workbook, `Beneficiary_Survey_Export_${Date.now()}.xlsx`);
  };

  const handleDeleteRow = async (recordId: string) => {
    await deleteBeneficiaryRecord(recordId);
    setDeletingRecordId(null);
    if (onRefresh) onRefresh();
  };

  const handleConfirmClearAll = async () => {
    await clearAllDatabase();
    setIsClearingAll(false);
    if (onRefresh) onRefresh();
  };

  return (
    <div className="space-y-3.5">
      {/* Top Filter Bar & Live Record Counter */}
      <GlassCard className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          
          {/* Left: Search Box & Record Counter Pill */}
          <div className="flex items-center gap-2.5 flex-1 max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search across all Excel columns (Beneficiary Code, Agent, Reason)..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#065fd4]"
              />
            </div>

            {/* Prominent Live Record Counter */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-indigo-950/60 border border-blue-200 dark:border-indigo-800 text-xs font-mono shrink-0 shadow-2xs">
              <Table className="w-3.5 h-3.5 text-[#065fd4] dark:text-indigo-400" />
              <span className="font-bold text-[#065fd4] dark:text-indigo-300">
                {filteredRecords.length.toLocaleString()}
              </span>
              <span className="text-slate-500 text-[11px]">
                / {records.length.toLocaleString()} Rows
              </span>
            </div>
          </div>

          {/* Right Action Buttons & Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            
            {/* 1. Dynamic Telecaller Filter */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Agent:</span>
              <select
                value={agentFilter}
                onChange={(e) => {
                  setAgentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer max-w-[140px] truncate"
              >
                <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Agents ({uniqueAgents.length})</option>
                {uniqueAgents.map((ag) => (
                  <option key={ag} value={ag} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Add Custom Column Filter Button */}
            <button
              onClick={() => setShowAddFilterModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-300 border border-blue-200 dark:border-indigo-800 hover:bg-blue-100 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Column Filter</span>
            </button>

            {/* 3. Column Visibility Manager */}
            <button
              onClick={() => setShowColumnManager(!showColumnManager)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                showColumnManager
                  ? "bg-slate-200 dark:bg-slate-700 border-slate-400 text-slate-900 dark:text-white"
                  : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Columns ({visibleHeaders.length})</span>
            </button>

            {/* 4. Export Excel */}
            <button
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            {/* Clear All Data */}
            {records.length > 0 && (
              isClearingAll ? (
                <div className="flex items-center gap-1.5 text-xs bg-rose-50 dark:bg-rose-950/60 p-1 rounded-lg border border-rose-200">
                  <span className="text-rose-600 font-bold px-1">Delete all records?</span>
                  <button
                    onClick={handleConfirmClearAll}
                    className="px-2 py-0.5 bg-rose-600 text-white rounded font-bold hover:bg-rose-700 transition-colors"
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => setIsClearingAll(false)}
                    className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsClearingAll(true)}
                  className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                  title="Wipe entire database"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
          </div>
        </div>

        {/* Active Filters Chips Bar */}
        {hasAnyFilterActive && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 flex-wrap text-xs">
            <span className="font-bold text-slate-500 text-[11px] flex items-center gap-1">
              <ListFilter className="w-3.5 h-3.5 text-[#065fd4]" />
              Active Filters:
            </span>

            {/* Column Multi-Filters Chips */}
            {Object.entries(columnMultiFilters).map(([col, vals]) => (
              <span
                key={col}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-indigo-950/80 border border-blue-300 dark:border-indigo-700 text-slate-900 dark:text-white font-mono text-[11px]"
              >
                <strong className="text-[#065fd4] dark:text-indigo-400">{col}:</strong>
                <span className="font-bold">{vals.length} values selected</span>
                <button
                  onClick={() => handleClearSingleColumnMultiFilter(col)}
                  className="p-0.5 hover:bg-blue-200 dark:hover:bg-indigo-800 rounded-full text-slate-500 hover:text-slate-900"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {/* Rule-Based Filters Chips */}
            {columnFilters.map((f) => (
              <span
                key={f.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-indigo-950/80 border border-blue-300 dark:border-indigo-700 text-slate-900 dark:text-white font-mono text-[11px]"
              >
                <strong className="text-[#065fd4] dark:text-indigo-400">{f.column}</strong>
                <span>{f.operator === "equals" ? "=" : f.operator}</span>
                <span className="font-bold">"{f.value}"</span>
                <button
                  onClick={() => handleRemoveColumnRule(f.id)}
                  className="p-0.5 hover:bg-blue-200 dark:hover:bg-indigo-800 rounded-full text-slate-500 hover:text-slate-900"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            <button
              onClick={handleClearAllFilters}
              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer ml-2"
            >
              Clear All Filters
            </button>
          </div>
        )}

        {/* Column Visibility Manager Panel */}
        {showColumnManager && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Select Excel Headers to Display
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button onClick={selectAllHeaders} className="text-[#065fd4] hover:underline font-bold">
                  Select All
                </button>
                <span>&bull;</span>
                <button onClick={resetDefaultHeaders} className="text-slate-500 hover:underline">
                  Reset Default
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1 max-h-48 overflow-y-auto">
              {allAvailableHeaders.map((header) => {
                const isSelected = visibleHeaders.includes(header);
                return (
                  <button
                    key={header}
                    onClick={() => toggleHeaderVisibility(header)}
                    className={`flex items-center gap-2 p-2 rounded-xl text-left text-xs font-mono transition-all border ${
                      isSelected
                        ? "bg-blue-50 dark:bg-indigo-950/70 border-blue-300 dark:border-indigo-600 text-[#065fd4] dark:text-indigo-300 font-bold"
                        : "bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? "bg-[#065fd4] border-[#065fd4] text-white"
                          : "border-slate-400 dark:border-slate-600"
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5" />}
                    </div>
                    <span className="truncate" title={header}>
                      {header}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Raw Table with Vertical Multi-Select Column Filter Dropdown */}
      <GlassCard className="overflow-visible border border-slate-200 dark:border-slate-800 shadow-sm relative">
        <div className="overflow-x-auto min-h-[380px]">
          <table className="w-full text-left text-xs">
            {/* Table Header */}
            <thead className="bg-slate-100/90 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono text-[11px] border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 backdrop-blur-xs">
              <tr>
                <th className="p-3 w-10 text-center text-slate-400">#</th>
                {visibleHeaders.map((header) => {
                  const valStats = getColumnValueStats(header);
                  const isDropdownOpen = activeHeaderDropdown === header;
                  const activeFilterVals = columnMultiFilters[header] || [];
                  const isFiltered = activeFilterVals.length > 0 && activeFilterVals.length < valStats.length;

                  // Filtered values by search inside dropdown
                  const filteredDropdownStats = valStats.filter((s) =>
                    s.value.toLowerCase().includes(headerSearchTerm.toLowerCase())
                  );

                  return (
                    <th key={header} className="p-3 whitespace-nowrap relative group">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold">{header}</span>
                        {valStats.length > 0 && (
                          <button
                            onClick={() => handleOpenHeaderDropdown(header)}
                            className={`p-1 rounded transition-colors cursor-pointer ${
                              isFiltered
                                ? "bg-blue-600 text-white font-bold"
                                : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800"
                            }`}
                            title={`Filter ${header}`}
                          >
                            <Filter className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Clean Vertical Multi-Select Dropdown Menu */}
                      {isDropdownOpen && (
                        <div
                          ref={dropdownRef}
                          className="absolute left-0 top-full mt-1.5 w-72 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 font-sans space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
                          style={{ minWidth: "260px" }}
                        >
                          {/* Dropdown Header */}
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                            <div className="min-w-0 pr-2">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                Filter: {header}
                              </h4>
                              <p className="text-[10px] text-slate-500 font-mono">
                                {valStats.length} unique values found
                              </p>
                            </div>
                            <button
                              onClick={() => setActiveHeaderDropdown(null)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Search values inside dropdown */}
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={headerSearchTerm}
                              onChange={(e) => setHeaderSearchTerm(e.target.value)}
                              placeholder="Search values..."
                              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4]"
                              autoFocus
                            />
                          </div>

                          {/* Quick Select All / Deselect All */}
                          <div className="flex items-center justify-between text-[11px] pt-0.5 px-0.5">
                            <button
                              type="button"
                              onClick={() => setDraftCheckedValues(valStats.map((s) => s.value))}
                              className="text-[#065fd4] dark:text-indigo-400 hover:underline font-bold cursor-pointer"
                            >
                              Select All
                            </button>
                            <button
                              type="button"
                              onClick={() => setDraftCheckedValues([])}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Clear All
                            </button>
                          </div>

                          {/* Vertical Checkbox List */}
                          <div className="max-h-52 overflow-y-auto space-y-1 pr-1 font-mono text-xs divide-y divide-slate-100 dark:divide-slate-800/60">
                            {filteredDropdownStats.map((stat) => {
                              const isChecked = draftCheckedValues.includes(stat.value);

                              return (
                                <label
                                  key={stat.value}
                                  onClick={() => handleToggleValueCheckbox(stat.value)}
                                  className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer select-none transition-colors"
                                >
                                  <div className="flex items-center gap-2 min-w-0 pr-2">
                                    <div
                                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                        isChecked
                                          ? "bg-[#065fd4] border-[#065fd4] text-white"
                                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                                      }`}
                                    >
                                      {isChecked && <Check className="w-3 h-3" />}
                                    </div>
                                    <span className="truncate text-slate-800 dark:text-slate-200" title={stat.value}>
                                      {stat.value}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                    ({stat.count})
                                  </span>
                                </label>
                              );
                            })}

                            {filteredDropdownStats.length === 0 && (
                              <div className="text-center py-4 text-xs text-slate-400">
                                No values match "{headerSearchTerm}"
                              </div>
                            )}
                          </div>

                          {/* Dropdown Action Footer */}
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleClearSingleColumnMultiFilter(header)}
                              className="px-2.5 py-1 text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyHeaderMultiFilter(header)}
                              className="px-4 py-1.5 bg-[#065fd4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            >
                              Apply ({draftCheckedValues.length})
                            </button>
                          </div>
                        </div>
                      )}
                    </th>
                  );
                })}
                <th className="p-3 w-14 text-center">Action</th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850 font-mono text-[11px]">
              {paginatedRecords.map((record, index) => {
                const globalIndex = (currentPage - 1) * pageSize + index + 1;

                return (
                  <tr key={record.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                    <td className="p-3 text-center text-slate-400">{globalIndex}</td>
                    {visibleHeaders.map((header) => {
                      const cellValue = record.rawRow?.[header] ?? (record as any)[header];
                      const displayVal = cellValue !== undefined && cellValue !== null && String(cellValue).trim() !== ""
                        ? String(cellValue)
                        : "-";

                      return (
                        <td key={header} className="p-3 whitespace-nowrap text-slate-800 dark:text-slate-200">
                          {displayVal}
                        </td>
                      );
                    })}
                    <td className="p-3 text-center">
                      {deletingRecordId === record.id ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleDeleteRow(record.id)}
                            className="p-1 bg-rose-600 text-white rounded hover:bg-rose-700 font-bold cursor-pointer"
                            title="Confirm"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeletingRecordId(null)}
                            className="p-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeletingRecordId(record.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

              {paginatedRecords.length === 0 && (
                <tr>
                  <td colSpan={visibleHeaders.length + 2} className="p-12 text-center text-slate-400 font-sans text-xs">
                    {hasAnyFilterActive ? (
                      <div className="space-y-2">
                        <p>No survey records match your active search and column filters.</p>
                        <button
                          onClick={handleClearAllFilters}
                          className="text-xs font-bold text-[#065fd4] hover:underline cursor-pointer"
                        >
                          Reset & Clear All Filters
                        </button>
                      </div>
                    ) : (
                      "No survey records available in database."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination & Scope Footer */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 font-mono">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong className="text-slate-900 dark:text-white">{filteredRecords.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</strong> to{" "}
              <strong className="text-slate-900 dark:text-white">
                {Math.min(currentPage * pageSize, filteredRecords.length)}
              </strong>{" "}
              of <strong className="text-[#065fd4] dark:text-indigo-400">{filteredRecords.length.toLocaleString()}</strong> filtered rows ({records.length.toLocaleString()} total raw rows)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            >
              <option value={50}>50 rows/page</option>
              <option value={100}>100 rows/page (Default)</option>
              <option value={250}>250 rows/page</option>
              <option value={500}>500 rows/page</option>
              <option value={1000}>1,000 rows/page</option>
              <option value={2500}>2,500 rows/page</option>
              <option value={5000}>5,000 rows/page</option>
              <option value={10000}>10,000 rows/page</option>
            </select>

            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage <= 1}
              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              title="First Page"
            >
              &laquo;
            </button>

            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage >= totalPages}
              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              title="Last Page"
            >
              &raquo;
            </button>
          </div>
        </div>
      </GlassCard>

      {/* Add Custom Column Filter Modal */}
      {showAddFilterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 w-full max-w-md rounded-2xl shadow-2xl p-5 space-y-4">
            
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#065fd4]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Add Column-Level Filter Rule
                </h3>
              </div>
              <button
                onClick={() => setShowAddFilterModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Column Field */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Select Column Header:</label>
              <select
                value={newFilterCol}
                onChange={(e) => setNewFilterCol(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4] font-mono"
              >
                {allAvailableHeaders.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            {/* Condition Operator */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Match Condition:</label>
              <select
                value={newFilterOp}
                onChange={(e) => setNewFilterOp(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4]"
              >
                <option value="contains">Contains (Partial Match)</option>
                <option value="equals">Equals (Exact Match)</option>
                <option value="not_equals">Does Not Equal</option>
                <option value="not_contains">Does Not Contain</option>
                <option value="starts_with">Starts With</option>
              </select>
            </div>

            {/* Filter Value */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Filter Value / Keyword:</label>
              <input
                type="text"
                value={newFilterVal}
                onChange={(e) => setNewFilterVal(e.target.value)}
                placeholder="e.g. Asam Center 1 or Tinsukia..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4]"
                autoFocus
              />
            </div>

            {/* Modal Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddFilterModal(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddColumnFilter}
                disabled={!newFilterVal.trim()}
                className="px-5 py-1.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                Apply Filter Rule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
