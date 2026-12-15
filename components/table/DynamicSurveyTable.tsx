"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { BeneficiaryRecord, SurveyDataset, SurveyFolder } from "@/lib/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { toggleHideBeneficiaryRecord } from "@/lib/firestoreService";
import {
  Search,
  Folder,
  FileSpreadsheet,
  Download,
  Filter,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  Layers,
  Phone,
  User,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Hash,
  Check,
  RotateCcw,
} from "lucide-react";
import * as XLSX from "xlsx";

interface DynamicSurveyTableProps {
  records: BeneficiaryRecord[];
  folders: SurveyFolder[];
  datasets: SurveyDataset[];
  selectedFolderId: string;
  onSelectFolder: (folderId: string) => void;
  selectedDatasetId: string | string[];
  onSelectDataset: (datasetId: any) => void;
  onRefresh?: () => void;
}

export const DynamicSurveyTable: React.FC<DynamicSurveyTableProps> = ({
  records,
  folders,
  datasets,
  selectedFolderId,
  onSelectFolder,
  selectedDatasetId,
  onSelectDataset,
  onRefresh,
}) => {
  const [localRecords, setLocalRecords] = useState<BeneficiaryRecord[]>(records);

  useEffect(() => {
    setLocalRecords(records);
  }, [records]);

  const handleToggleHide = async (recordId: string) => {
    // 1. Instant local optimistic update: row stays in exact position, just isHidden toggles
    setLocalRecords((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, isHidden: !r.isHidden } : r))
    );
    // 2. Persist in storage & Firestore in background without reloading whole page
    await toggleHideBeneficiaryRecord(recordId);
  };

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(100); // Default 100 rows
  const [selectedRecord, setSelectedRecord] = useState<BeneficiaryRecord | null>(null);
  const [visibleColumnsModal, setVisibleColumnsModal] = useState(false);
  const [hiddenColumns, setHiddenColumns] = useState<Record<string, boolean>>({});

  // Column Filters State: mapping columnKey -> array of selected distinct values
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [activeFilterColumn, setActiveFilterColumn] = useState<string | null>(null);
  const [filterSearchQuery, setFilterSearchQuery] = useState("");
  const [tempSelectedValues, setTempSelectedValues] = useState<string[]>([]);

  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Close filter popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setActiveFilterColumn(null);
      }
    };
    if (activeFilterColumn) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [activeFilterColumn]);

  // Filter datasets belonging to selected folder
  const filteredDatasets = useMemo(() => {
    if (selectedFolderId === "all") return datasets;
    return datasets.filter((d) => d.folderId === selectedFolderId || (!d.folderId && selectedFolderId === "folder_default"));
  }, [datasets, selectedFolderId]);

  const selectedDatasetIds = useMemo<string[]>(() => {
    if (Array.isArray(selectedDatasetId)) return selectedDatasetId;
    return [selectedDatasetId || "all"];
  }, [selectedDatasetId]);

  // Filter records belonging to selected folder and dataset
  const scopedRecords = useMemo(() => {
    let list = localRecords;
    if (selectedFolderId !== "all") {
      const activeFolder = folders.find((f) => f.id === selectedFolderId);
      list = list.filter(
        (r) =>
          r.folderId === selectedFolderId ||
          (activeFolder && r.folderName?.toLowerCase() === activeFolder.name?.toLowerCase()) ||
          (!r.folderId && selectedFolderId === "folder_default")
      );
    }
    if (selectedDatasetIds.length > 0 && !selectedDatasetIds.includes("all")) {
      list = list.filter((r) => selectedDatasetIds.includes(r.uploadId || ""));
    }
    return list;
  }, [localRecords, selectedFolderId, selectedDatasetIds, folders]);

  // Extract all dynamic headers present according to the selected sheet / folder
  const dynamicHeaders = useMemo(() => {
    if (scopedRecords.length === 0) return [];
    
    // If a specific dataset is selected and has rawHeaders saved, prioritize that exact column list
    if (selectedDatasetId !== "all") {
      const currentDataset = datasets.find((d) => d.id === selectedDatasetId);
      if (currentDataset?.rawHeaders && currentDataset.rawHeaders.length > 0) {
        return currentDataset.rawHeaders;
      }
    }

    // Otherwise, collect all unique keys from rawRow preserving order
    const headerSet = new Set<string>();
    scopedRecords.slice(0, 150).forEach((r) => {
      if (r.rawRow) {
        Object.keys(r.rawRow).forEach((k) => {
          if (k.trim()) headerSet.add(k);
        });
      }
    });

    if (headerSet.size === 0) {
      return ["beneficiary", "agentName", "callStatus", "willingness", "slotConfirmed", "callDate"];
    }

    return Array.from(headerSet);
  }, [scopedRecords, selectedDatasetId, datasets]);

  // Compute unique values and occurrences for the active filter column
  const activeColumnUniqueValues = useMemo(() => {
    if (!activeFilterColumn) return [];

    if (activeFilterColumn === "__hide_status__") {
      const counts: Record<string, number> = {
        "Visible (Active)": 0,
        Hidden: 0,
      };
      scopedRecords.forEach((r) => {
        if (r.isHidden) {
          counts["Hidden"]++;
        } else {
          counts["Visible (Active)"]++;
        }
      });
      return [
        { val: "Visible (Active)", count: counts["Visible (Active)"] },
        { val: "Hidden", count: counts["Hidden"] },
      ];
    }

    const counts: Record<string, number> = {};
    scopedRecords.forEach((r) => {
      const val = r.rawRow ? r.rawRow[activeFilterColumn] : (r as any)[activeFilterColumn];
      const str = val !== undefined && val !== null && String(val).trim() !== "" ? String(val).trim() : "(Blank)";
      counts[str] = (counts[str] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([val, count]) => ({ val, count }))
      .sort((a, b) => b.count - a.count);
  }, [scopedRecords, activeFilterColumn]);

  // Filtered unique values based on search inside the popover
  const filteredPopoverValues = useMemo(() => {
    if (!filterSearchQuery.trim()) return activeColumnUniqueValues;
    const q = filterSearchQuery.toLowerCase();
    return activeColumnUniqueValues.filter((item) => item.val.toLowerCase().includes(q));
  }, [activeColumnUniqueValues, filterSearchQuery]);

  // Open Column Filter Popover
  const handleOpenColumnFilter = (column: string) => {
    setActiveFilterColumn(column);
    setFilterSearchQuery("");
    // If filter already exists for this column, initialize temp state with it, else select all
    if (columnFilters[column] && columnFilters[column].length > 0) {
      setTempSelectedValues([...columnFilters[column]]);
    } else {
      if (column === "__hide_status__") {
        setTempSelectedValues(["Visible (Active)", "Hidden"]);
      } else {
        const counts: Record<string, number> = {};
        scopedRecords.forEach((r) => {
          const val = r.rawRow ? r.rawRow[column] : (r as any)[column];
          const str = val !== undefined && val !== null && String(val).trim() !== "" ? String(val).trim() : "(Blank)";
          counts[str] = (counts[str] || 0) + 1;
        });
        setTempSelectedValues(Object.keys(counts));
      }
    }
  };

  // Apply column filter
  const handleApplyColumnFilter = () => {
    if (!activeFilterColumn) return;
    // If all values are selected, remove the filter
    const totalUniqueCount = activeColumnUniqueValues.length;
    if (tempSelectedValues.length === totalUniqueCount || tempSelectedValues.length === 0) {
      const updated = { ...columnFilters };
      delete updated[activeFilterColumn];
      setColumnFilters(updated);
    } else {
      setColumnFilters({
        ...columnFilters,
        [activeFilterColumn]: tempSelectedValues,
      });
    }
    setActiveFilterColumn(null);
    setCurrentPage(1);
  };

  // Clear single column filter
  const handleClearSingleColumnFilter = (column: string) => {
    const updated = { ...columnFilters };
    delete updated[column];
    setColumnFilters(updated);
    if (activeFilterColumn === column) {
      setActiveFilterColumn(null);
    }
    setCurrentPage(1);
  };

  // Clear all column filters
  const handleClearAllColumnFilters = () => {
    setColumnFilters({});
    setActiveFilterColumn(null);
    setCurrentPage(1);
  };

  const activeFiltersCount = Object.keys(columnFilters).length;

  // Filter Records across global search AND per-column checklist filters
  const filteredRecords = useMemo(() => {
    let list = scopedRecords;

    // 1. Global text search
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        if (r.beneficiaryName?.toLowerCase().includes(q)) return true;
        if (r.agentName?.toLowerCase().includes(q)) return true;
        if (r.callStatus?.toLowerCase().includes(q)) return true;
        if (r.normalizedReason?.toLowerCase().includes(q)) return true;
        if (r.rawRow) {
          for (const val of Object.values(r.rawRow)) {
            if (String(val || "").toLowerCase().includes(q)) return true;
          }
        }
        return false;
      });
    }

    // 2. Per-column checklist filters
    for (const [col, allowedValues] of Object.entries(columnFilters)) {
      if (allowedValues && allowedValues.length > 0) {
        if (col === "__hide_status__") {
          list = list.filter((r) => {
            const statusStr = r.isHidden ? "Hidden" : "Visible (Active)";
            return allowedValues.includes(statusStr);
          });
        } else {
          list = list.filter((r) => {
            const val = r.rawRow ? r.rawRow[col] : (r as any)[col];
            const str = val !== undefined && val !== null && String(val).trim() !== "" ? String(val).trim() : "(Blank)";
            return allowedValues.includes(str);
          });
        }
      }
    }

    return list;
  }, [scopedRecords, search, columnFilters]);

  // Pagination
  const totalPages = Math.ceil(filteredRecords.length / rowsPerPage) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredRecords.slice(start, start + rowsPerPage);
  }, [filteredRecords, currentPage, rowsPerPage]);

  const handleExportExcel = () => {
    if (filteredRecords.length === 0) return;
    const exportData = filteredRecords.map((r) => r.rawRow || r);
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Survey Data");
    XLSX.writeFile(wb, `EKMS_Survey_Export_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  const activeHeaders = dynamicHeaders.filter((h) => !hiddenColumns[h]);

  return (
    <div className="space-y-4">
      {/* 1. Folder Navigation Selector Bar */}
      <GlassCard className="p-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider pl-1 shrink-0 flex items-center gap-1.5">
            <Folder className="w-3.5 h-3.5 text-amber-500" />
            <span>Folder:</span>
          </span>

          {/* "All Folders" Chip */}
          <button
            onClick={() => {
              onSelectFolder("all");
              onSelectDataset("all");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
              selectedFolderId === "all"
                ? "bg-[#065fd4] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Folders</span>
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${selectedFolderId === "all" ? "bg-white/20 text-white" : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400"}`}>
              {localRecords.filter((r) => !r.isHidden).length}
            </span>
          </button>

          {/* User Custom and Default Folders */}
          {folders.map((folder) => {
            const isSelected = selectedFolderId === folder.id;
            const folderCount = localRecords.filter(
              (r) =>
                (r.folderId === folder.id ||
                  (r.folderName && r.folderName.toLowerCase() === folder.name.toLowerCase()) ||
                  (!r.folderId && folder.id === "folder_default")) &&
                !r.isHidden
            ).length;

            return (
              <button
                key={folder.id}
                onClick={() => {
                  onSelectFolder(folder.id);
                  onSelectDataset("all");
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  isSelected
                    ? "bg-[#065fd4] text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-amber-500" />
                <span>{folder.name}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                    isSelected ? "bg-white/20 text-white" : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {folderCount}
                </span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      {/* 2. Search, Dataset Dropdown, Filters & Export Actions */}
      <GlassCard className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Global Search, Dataset Filter & Reset Column Filters */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={`Search in ${filteredRecords.length} records...`}
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-[#065fd4] focus:outline-hidden text-slate-900 dark:text-white font-medium"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Dataset Selector within selected folder (Multi-Select) */}
          {filteredDatasets.length > 0 && (
            <CustomDropdown
              value={selectedDatasetId}
              onChange={(val) => {
                onSelectDataset(val);
                setCurrentPage(1);
              }}
              isMulti={true}
              prefix="Sheet:"
              theme="emerald"
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
              dropdownWidth="w-80 sm:w-[420px] max-w-lg"
              options={[
                {
                  value: "all",
                  label: `All Sheets (${filteredDatasets.length})`,
                  icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />,
                },
                ...filteredDatasets.map((d) => ({
                  value: d.id,
                  label: d.fileName,
                  badge: `${localRecords.filter((r) => r.uploadId === d.id && !r.isHidden).length.toLocaleString()} rows`,
                  icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />,
                })),
              ]}
            />
          )}

          {/* Clear Active Column Filters Button (if active) */}
          {activeFiltersCount > 0 && (
            <button
              onClick={handleClearAllColumnFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold text-[#065fd4] bg-blue-50 dark:bg-indigo-950/60 border border-blue-200 dark:border-indigo-800 hover:bg-blue-100 transition-colors cursor-pointer"
              title="Reset all applied column filters"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Column Filters ({activeFiltersCount})</span>
            </button>
          )}

          {/* Total Active Rows Badge */}
          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-mono">
            <span className="font-bold text-slate-800 dark:text-slate-200">{filteredRecords.filter((r) => !r.isHidden).length}</span>
            <span>/ {scopedRecords.filter((r) => !r.isHidden).length} Rows</span>
          </div>
        </div>

        {/* Right: Columns & Export Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setVisibleColumnsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            title="Configure Visible Columns"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Columns ({activeHeaders.length})</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </GlassCard>

      {/* 3. Universal Dynamic Table with Per-Column Filter Dropdown */}
      <GlassCard className="p-0 overflow-hidden relative">
        <div className="overflow-x-auto max-h-[650px] scrollbar-thin">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3.5 text-center w-12 bg-slate-100 dark:bg-slate-900">#</th>
                {activeHeaders.map((header) => {
                  const isFiltered = Boolean(columnFilters[header] && columnFilters[header].length > 0);
                  const isOpen = activeFilterColumn === header;

                  return (
                    <th
                      key={header}
                      className="p-3 whitespace-nowrap select-none relative group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate max-w-[200px]" title={header}>
                          {header}
                        </span>

                        {/* Interactive Column Filter Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isOpen) {
                              setActiveFilterColumn(null);
                            } else {
                              handleOpenColumnFilter(header);
                            }
                          }}
                          className={`p-1 rounded-md transition-all flex items-center justify-center cursor-pointer ${
                            isFiltered
                              ? "bg-[#065fd4] text-white shadow-xs"
                              : "text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
                          }`}
                          title={`Filter by ${header}`}
                        >
                          <Filter className={`w-3 h-3 ${isFiltered ? "fill-current" : ""}`} />
                        </button>
                      </div>

                      {/* Excel-Style Column Filter Popover Dropdown */}
                      {isOpen && (
                        <div
                          ref={filterPopoverRef}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-full mt-1 w-64 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-xs font-normal normal-case space-y-2.5 animate-in fade-in zoom-in-95"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              Filter: {header}
                            </span>
                            <button
                              onClick={() => setActiveFilterColumn(null)}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Filter Search Input */}
                          <div className="relative">
                            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={filterSearchQuery}
                              onChange={(e) => setFilterSearchQuery(e.target.value)}
                              placeholder="Search values..."
                              className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                              autoFocus
                            />
                          </div>

                          {/* Select All / Clear All Toggles */}
                          <div className="flex items-center justify-between text-[11px] px-0.5 text-slate-500">
                            <button
                              type="button"
                              onClick={() => {
                                setTempSelectedValues(activeColumnUniqueValues.map((i) => i.val));
                              }}
                              className="text-[#065fd4] hover:underline font-semibold cursor-pointer"
                            >
                              Select All
                            </button>
                            <button
                              type="button"
                              onClick={() => setTempSelectedValues([])}
                              className="text-rose-600 hover:underline font-semibold cursor-pointer"
                            >
                              Clear All
                            </button>
                          </div>

                          {/* Value Checkbox List */}
                          <div className="max-h-44 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
                            {filteredPopoverValues.map(({ val, count }) => {
                              const isChecked = tempSelectedValues.includes(val);
                              return (
                                <label
                                  key={val}
                                  className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs select-none"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        if (isChecked) {
                                          setTempSelectedValues(tempSelectedValues.filter((v) => v !== val));
                                        } else {
                                          setTempSelectedValues([...tempSelectedValues, val]);
                                        }
                                      }}
                                      className="w-3.5 h-3.5 rounded text-[#065fd4] accent-[#065fd4]"
                                    />
                                    <span className="truncate text-slate-800 dark:text-slate-200" title={val}>
                                      {val}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-1">
                                    ({count})
                                  </span>
                                </label>
                              );
                            })}

                            {filteredPopoverValues.length === 0 && (
                              <p className="text-[11px] text-center text-slate-400 py-3">
                                No values match "{filterSearchQuery}"
                              </p>
                            )}
                          </div>

                          {/* Apply & Reset Buttons */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            {isFiltered && (
                              <button
                                type="button"
                                onClick={() => handleClearSingleColumnFilter(header)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Reset
                              </button>
                            )}
                            <div className="flex items-center gap-1.5 ml-auto">
                              <button
                                type="button"
                                onClick={() => setActiveFilterColumn(null)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleApplyColumnFilter}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#065fd4] text-white hover:bg-blue-700 cursor-pointer"
                              >
                                Apply
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </th>
                  );
                })}
                {/* Hide Column Header with Filter Dropdown */}
                {(() => {
                  const header = "__hide_status__";
                  const isFiltered = Boolean(columnFilters[header] && columnFilters[header].length > 0);
                  const isOpen = activeFilterColumn === header;

                  return (
                    <th className="p-3 text-center w-20 bg-slate-100 dark:bg-slate-900 relative select-none">
                      <div className="flex items-center justify-center gap-1.5">
                        <span>Hide</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isOpen) {
                              setActiveFilterColumn(null);
                            } else {
                              handleOpenColumnFilter(header);
                            }
                          }}
                          className={`p-1 rounded-md transition-all flex items-center justify-center cursor-pointer ${
                            isFiltered
                              ? "bg-[#065fd4] text-white shadow-xs"
                              : "text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
                          }`}
                          title="Filter Hide/Unhide status"
                        >
                          <Filter className={`w-3 h-3 ${isFiltered ? "fill-current" : ""}`} />
                        </button>
                      </div>

                      {/* Hide Filter Dropdown Popover */}
                      {isOpen && (
                        <div
                          ref={filterPopoverRef}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-xs font-normal normal-case space-y-2.5 animate-in fade-in zoom-in-95 text-left"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              Filter Hide Status
                            </span>
                            <button
                              onClick={() => setActiveFilterColumn(null)}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Value Checkbox List */}
                          <div className="space-y-1">
                            {activeColumnUniqueValues.map(({ val, count }) => {
                              const isChecked = tempSelectedValues.includes(val);
                              return (
                                <label
                                  key={val}
                                  className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs select-none"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {
                                        if (isChecked) {
                                          setTempSelectedValues(tempSelectedValues.filter((v) => v !== val));
                                        } else {
                                          setTempSelectedValues([...tempSelectedValues, val]);
                                        }
                                      }}
                                      className="w-3.5 h-3.5 rounded text-[#065fd4] accent-[#065fd4]"
                                    />
                                    <span className="truncate text-slate-800 dark:text-slate-200">
                                      {val}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-1">
                                    ({count})
                                  </span>
                                </label>
                              );
                            })}
                          </div>

                          {/* Apply & Reset Buttons */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            {isFiltered && (
                              <button
                                type="button"
                                onClick={() => handleClearSingleColumnFilter(header)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                            <div className="flex items-center gap-1.5 ml-auto">
                              <button
                                type="button"
                                onClick={() => setActiveFilterColumn(null)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleApplyColumnFilter}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#065fd4] text-white hover:bg-blue-700 cursor-pointer"
                              >
                                Apply
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </th>
                  );
                })()}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-950 font-normal">
              {paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={activeHeaders.length + 2} className="py-16 text-center text-slate-400">
                    <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                    <p className="font-semibold text-slate-600 dark:text-slate-300">No records found matching your filters</p>
                    <p className="text-xs text-slate-400 mt-0.5">Try clearing your search or column filters</p>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((record, index) => {
                  const globalIndex = (currentPage - 1) * rowsPerPage + index + 1;

                  return (
                    <tr
                      key={record.id || index}
                      onClick={() => setSelectedRecord(record)}
                      className={`transition-colors cursor-pointer group ${
                        record.isHidden
                          ? "opacity-45 bg-slate-50/80 dark:bg-slate-900/40 hover:opacity-75"
                          : "hover:bg-blue-50/50 dark:hover:bg-slate-900/60"
                      }`}
                    >
                      <td className="p-3 text-center text-slate-400 font-mono text-[11px]">
                        {globalIndex}
                      </td>

                      {activeHeaders.map((header) => {
                        const rawVal = record.rawRow ? record.rawRow[header] : (record as any)[header];
                        const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : "-";

                        // Status styling
                        const isConnected = strVal.toLowerCase() === "connected" || strVal.toLowerCase() === "answered";
                        const isConfirmed = strVal.toLowerCase() === "confirmed" || strVal.toLowerCase() === "yes";
                        const isNo = strVal.toLowerCase() === "no" || strVal.toLowerCase() === "not interested";

                        return (
                          <td key={header} className="p-3 whitespace-nowrap text-slate-800 dark:text-slate-200">
                            {isConnected ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                                {strVal}
                              </span>
                            ) : isConfirmed ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                                {strVal}
                              </span>
                            ) : isNo ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                                {strVal}
                              </span>
                            ) : (
                              <span className="text-xs">{strVal}</span>
                            )}
                          </td>
                        );
                      })}

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleHide(record.id);
                          }}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            record.isHidden
                              ? "text-amber-500 hover:text-amber-600 bg-amber-50 dark:bg-amber-950/50"
                              : "text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                          title={
                            record.isHidden
                              ? "Unhide this row (include in counts)"
                              : "Hide this row (exclude from counts)"
                          }
                        >
                          {record.isHidden ? (
                            <EyeOff className="w-4 h-4 text-amber-500" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 4. Table Pagination & Info Footer (Options: 100, 200, 500, 700, 1000) */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-slate-500 font-mono">
            <span>
              Showing {filteredRecords.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} to{" "}
              {Math.min(currentPage * rowsPerPage, filteredRecords.length)} of {filteredRecords.length} rows
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Rows Per Page Selector: 100 (Default), 200, 500, 700, 1000 */}
            <div className="flex items-center gap-1.5 text-slate-500 text-xs">
              <span className="font-semibold">Rows:</span>
              <CustomDropdown
                value={rowsPerPage}
                onChange={(val) => {
                  setRowsPerPage(Number(val));
                  setCurrentPage(1);
                }}
                theme="neutral"
                dropdownWidth="w-28"
                searchable={false}
                options={[
                  { value: 100, label: "100" },
                  { value: 200, label: "200" },
                  { value: 500, label: "500" },
                  { value: 700, label: "700" },
                  { value: 1000, label: "1000" },
                ]}
              />
            </div>

            {/* Prev / Next Pagination */}
            <div className="flex items-center gap-1">
              <span className="font-mono text-slate-500 pr-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </GlassCard>

      {/* 5. Column Visibility Config Modal */}
      {visibleColumnsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-[#065fd4]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Configure Columns</h3>
              </div>
              <button
                onClick={() => setVisibleColumnsModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Toggle checkmarks to show or hide dynamic columns for the current sheet schema.
            </p>

            <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {dynamicHeaders.map((header) => {
                const isChecked = !hiddenColumns[header];
                return (
                  <label
                    key={header}
                    className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {
                        setHiddenColumns((prev) => ({
                          ...prev,
                          [header]: isChecked,
                        }));
                      }}
                      className="w-4 h-4 rounded text-[#065fd4] accent-[#065fd4]"
                    />
                    <span className="truncate" title={header}>
                      {header}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs">
              <button
                type="button"
                onClick={() => setHiddenColumns({})}
                className="text-[#065fd4] hover:underline font-semibold"
              >
                Show All
              </button>
              <button
                type="button"
                onClick={() => setVisibleColumnsModal(false)}
                className="px-4 py-2 rounded-xl bg-[#065fd4] text-white font-bold hover:bg-blue-700 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Record Details Modal Inspector */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-xl shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-[#065fd4]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedRecord.beneficiaryName || "Row Details"}
                </h3>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full key-value dictionary list */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {Object.entries(selectedRecord.rawRow || selectedRecord).map(([k, v]) => {
                if (k === "rawRow" || k === "uploadId") return null;
                return (
                  <div
                    key={k}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate" title={k}>
                      {k}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                      {String(v ?? "-")}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={async () => {
                  if (selectedRecord) {
                    await handleToggleHide(selectedRecord.id);
                    setSelectedRecord((prev) => (prev ? { ...prev, isHidden: !prev.isHidden } : null));
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  selectedRecord.isHidden
                    ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-2xs"
                    : "text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 border-amber-200 dark:border-amber-700/60"
                }`}
              >
                {selectedRecord.isHidden ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Unhide Record (Count in Totals)</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide Record (Do Not Count)</span>
                  </>
                )}
              </button>
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
