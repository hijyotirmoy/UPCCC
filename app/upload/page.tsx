"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { SurveyDataset, BeneficiaryRecord, IngestionPreview, SurveyFolder } from "@/lib/types";
import {
  fetchSurveyDatasets,
  fetchBeneficiaryRecords,
  fetchRecordsForDataset,
  saveBeneficiaryRecords,
  updateSurveyDataset,
  deleteSurveyDataset,
  deleteMultipleSurveyDatasets,
  checkDuplicateDataset,
  fetchFolders,
  createFolder,
  updateFolder,
  deleteFolder,
  setDefaultFolder,
  getGlobalDefaultScope,
  recordAuditLog,
} from "@/lib/firestoreService";
import { parseFileForPreview, parseFullDataset } from "@/lib/parser";
import { GlassCard } from "@/components/ui/GlassCard";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/context/ToastContext";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Trash2,
  Database,
  Calendar,
  Check,
  X,
  Edit3,
  Plus,
  Layers,
  Folder,
  FolderPlus,
  Pencil,
  Search,
  ChevronRight,
  Download,
  Bookmark,
  BookmarkCheck,
} from "lucide-react";
import confetti from "canvas-confetti";

const FOLDER_COLOR_PRESETS = [
  { id: "amber", name: "Amber", bg: "from-amber-500 to-orange-500", border: "border-amber-300 dark:border-amber-700/60", badge: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700/50" },
  { id: "indigo", name: "Blue", bg: "from-blue-600 to-indigo-600", border: "border-blue-300 dark:border-indigo-700/60", badge: "bg-blue-50 dark:bg-indigo-950/40 text-blue-800 dark:text-indigo-300 border-blue-200 dark:border-indigo-700/50" },
  { id: "emerald", name: "Emerald", bg: "from-emerald-500 to-teal-600", border: "border-emerald-300 dark:border-emerald-700/60", badge: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50" },
  { id: "purple", name: "Purple", bg: "from-purple-600 to-fuchsia-600", border: "border-purple-300 dark:border-purple-700/60", badge: "bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-700/50" },
  { id: "rose", name: "Rose", bg: "from-rose-500 to-pink-600", border: "border-rose-300 dark:border-rose-700/60", badge: "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-700/50" },
  { id: "cyan", name: "Cyan", bg: "from-cyan-500 to-blue-500", border: "border-cyan-300 dark:border-cyan-700/60", badge: "bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-700/50" },
];

export default function IngestPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [datasets, setDatasets] = useState<SurveyDataset[]>([]);
  const [folders, setFolders] = useState<SurveyFolder[]>([]);
  const [loadingDatasets, setLoadingDatasets] = useState(true);
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDefaultFolderId, setActiveDefaultFolderId] = useState<string>("folder_default");
  const [isSettingDefault, setIsSettingDefault] = useState(false);

  // Folder Modal (Create / Rename)
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<SurveyFolder | null>(null);
  const [folderNameInput, setFolderNameInput] = useState("");
  const [folderDescInput, setFolderDescInput] = useState("");
  const [folderColorInput, setFolderColorInput] = useState("amber");
  const [isSubmittingFolder, setIsSubmittingFolder] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<SurveyFolder | null>(null);

  // File Upload Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetFolderId, setTargetFolderId] = useState<string>("folder_default");
  const [showInlineNewFolder, setShowInlineNewFolder] = useState(false);
  const [inlineFolderName, setInlineFolderName] = useState("");

  const [customSheetName, setCustomSheetName] = useState<string>("");
  const [preview, setPreview] = useState<IngestionPreview | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadedRowsCount, setUploadedRowsCount] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Sheet-level Duplicate Warning
  const [isSheetDuplicate, setIsSheetDuplicate] = useState<boolean>(false);
  const [existingDataset, setExistingDataset] = useState<SurveyDataset | null>(null);
  const [parsedRecordsCache, setParsedRecordsCache] = useState<BeneficiaryRecord[]>([]);

  // Edit Sheet Details Modal State (Rename & Change Folder)
  const [showEditDatasetModal, setShowEditDatasetModal] = useState(false);
  const [editingDataset, setEditingDataset] = useState<SurveyDataset | null>(null);
  const [editDatasetName, setEditDatasetName] = useState("");
  const [editDatasetFolderId, setEditDatasetFolderId] = useState("folder_default");
  const [showInlineNewFolderInEdit, setShowInlineNewFolderInEdit] = useState(false);
  const [inlineFolderNameInEdit, setInlineFolderNameInEdit] = useState("");
  const [isUpdatingDataset, setIsUpdatingDataset] = useState(false);
  const [editErrorMessage, setEditErrorMessage] = useState<string | null>(null);

  // Deletion Confirmation States
  const [datasetToDelete, setDatasetToDelete] = useState<SurveyDataset | null>(null);

  // Bulk Deletion States
  const [selectedDatasetIds, setSelectedDatasetIds] = useState<string[]>([]);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [downloadingDatasetId, setDownloadingDatasetId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Automatically set default upload destination to currently selected folder
  useEffect(() => {
    if (selectedFolderFilter && selectedFolderFilter !== "all") {
      setTargetFolderId(selectedFolderFilter);
    }
  }, [selectedFolderFilter]);

  const loadData = async () => {
    setLoadingDatasets(true);
    const [datasetList, folderList, defaultScope] = await Promise.all([
      fetchSurveyDatasets(),
      fetchFolders(),
      getGlobalDefaultScope(),
    ]);
    setDatasets(datasetList);
    setFolders(folderList);

    const defaultId =
      (defaultScope?.folderIds && defaultScope.folderIds[0]) ||
      (folderList.find((f) => f.isDefault)?.id) ||
      "folder_default";
    setActiveDefaultFolderId(defaultId);

    if (folderList.length > 0 && targetFolderId === "folder_default") {
      setTargetFolderId(folderList[0].id);
    }
    setLoadingDatasets(false);
  };

  const handleMakeDefault = async (folderId: string, folderName: string) => {
    try {
      setIsSettingDefault(true);
      await setDefaultFolder(folderId);
      setActiveDefaultFolderId(folderId);
      setFolders((prev) =>
        prev.map((f) => ({
          ...f,
          isDefault: f.id === folderId,
        }))
      );
      toast.success(
        `"${folderName}" is now the sole default folder across the entire platform.`,
        "Default Folder Set"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to set default folder.", "Error");
    } finally {
      setIsSettingDefault(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener("ekms_records_updated", handleUpdate);
    window.addEventListener("ekms_folders_updated", handleUpdate);
    window.addEventListener("ekms_default_scope_updated", handleUpdate);
    return () => {
      window.removeEventListener("ekms_records_updated", handleUpdate);
      window.removeEventListener("ekms_folders_updated", handleUpdate);
      window.removeEventListener("ekms_default_scope_updated", handleUpdate);
    };
  }, []);

  // Compute folder stats (sheets count & records count)
  const folderStats = useMemo(() => {
    const stats: Record<string, { count: number; totalRows: number }> = {};
    folders.forEach((f) => {
      stats[f.id] = { count: 0, totalRows: 0 };
    });

    datasets.forEach((d) => {
      const fId = d.folderId || "folder_default";
      if (!stats[fId]) {
        stats[fId] = { count: 0, totalRows: 0 };
      }
      stats[fId].count += 1;
      stats[fId].totalRows += d.totalRecords;
    });

    return stats;
  }, [folders, datasets]);

  // Filter datasets by folder and search
  const filteredDatasets = useMemo(() => {
    let list = datasets;
    if (selectedFolderFilter !== "all") {
      list = list.filter((d) => (d.folderId || "folder_default") === selectedFolderFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) => d.fileName.toLowerCase().includes(q) || (d.folderName || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [datasets, selectedFolderFilter, searchQuery]);

  // Open Folder Create / Rename Modal
  const handleOpenFolderModal = (folder?: SurveyFolder) => {
    if (folder) {
      setEditingFolder(folder);
      setFolderNameInput(folder.name);
      setFolderDescInput(folder.description || "");
      setFolderColorInput(folder.color || "amber");
    } else {
      setEditingFolder(null);
      setFolderNameInput("");
      setFolderDescInput("");
      setFolderColorInput("amber");
    }
    setShowFolderModal(true);
  };

  // Submit Create or Edit Folder
  const handleSubmitFolderModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderNameInput.trim()) return;
    setIsSubmittingFolder(true);
    try {
      if (editingFolder) {
        await updateFolder({
          ...editingFolder,
          name: folderNameInput.trim(),
          description: folderDescInput.trim() || undefined,
          color: folderColorInput,
        });
        recordAuditLog({
          action: "RENAME_FOLDER",
          actionLabel: "Renamed Folder",
          adminEmail: user?.email || "admin",
          adminName: user?.name || "Admin",
          targetName: folderNameInput.trim(),
          details: `Renamed folder "${editingFolder.name}" to "${folderNameInput.trim()}".`,
        }).catch(() => {});
        toast.success(`Folder "${folderNameInput.trim()}" updated.`, "Folder Updated");
      } else {
        const created = await createFolder(folderNameInput.trim(), folderDescInput.trim(), folderColorInput);
        recordAuditLog({
          action: "CREATE_FOLDER",
          actionLabel: "Created Folder",
          adminEmail: user?.email || "admin",
          adminName: user?.name || "Admin",
          targetName: created.name,
          details: `Created folder "${created.name}".`,
        }).catch(() => {});
        setSelectedFolderFilter(created.id);
        setTargetFolderId(created.id);
        toast.success(`Folder "${created.name}" created successfully.`, "Folder Created");
      }
      await loadData();
      setShowFolderModal(false);
      setEditingFolder(null);
      setFolderNameInput("");
      setFolderDescInput("");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to save folder.", "Error");
    } finally {
      setIsSubmittingFolder(false);
    }
  };

  // Create Inline Folder from Upload Modal
  const handleCreateInlineFolder = async () => {
    if (!inlineFolderName.trim()) return;
    try {
      const created = await createFolder(inlineFolderName.trim(), "", "amber");
      recordAuditLog({
        action: "CREATE_FOLDER",
        actionLabel: "Created Folder",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: created.name,
        details: `Created folder "${created.name}".`,
      }).catch(() => {});
      await loadData();
      setTargetFolderId(created.id);
      setInlineFolderName("");
      setShowInlineNewFolder(false);
      toast.success(`Folder "${created.name}" created.`, "Folder Created");
    } catch (err) {
      console.error(err);
    }
  };

  // Create Inline Folder from Edit Sheet Modal
  const handleCreateInlineFolderInEdit = async () => {
    if (!inlineFolderNameInEdit.trim()) return;
    try {
      const created = await createFolder(inlineFolderNameInEdit.trim(), "", "amber");
      recordAuditLog({
        action: "CREATE_FOLDER",
        actionLabel: "Created Folder",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: created.name,
        details: `Created folder "${created.name}".`,
      }).catch(() => {});
      await loadData();
      setEditDatasetFolderId(created.id);
      setInlineFolderNameInEdit("");
      setShowInlineNewFolderInEdit(false);
      toast.success(`Folder "${created.name}" created.`, "Folder Created");
    } catch (err) {
      console.error(err);
    }
  };

  // Delete Folder with Confirmation
  const confirmDeleteFolder = async () => {
    if (!folderToDelete) return;
    const name = folderToDelete.name;
    try {
      await deleteFolder(folderToDelete.id);
      recordAuditLog({
        action: "DELETE_FOLDER",
        actionLabel: "Deleted Folder",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: name,
        details: `Deleted folder "${name}" and associated spreadsheets.`,
      }).catch(() => {});
      setFolderToDelete(null);
      if (selectedFolderFilter === folderToDelete.id) {
        setSelectedFolderFilter("all");
      }
      await loadData();
      toast.error(`Folder "${name}" deleted from database.`, "Folder Deleted");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete folder.", "Error");
    }
  };

  // Handle File Selection
  const handleFileSelect = async (file: File, folderId?: string) => {
    setErrorMessage(null);
    setSelectedFile(file);
    if (folderId) {
      setTargetFolderId(folderId);
    } else if (selectedFolderFilter && selectedFolderFilter !== "all") {
      setTargetFolderId(selectedFolderFilter);
    }
    
    // Default sheet name pre-filled from filename without extension
    const baseName = file.name.replace(/\.[^/.]+$/, "");
    setCustomSheetName(baseName);
    
    setIsParsing(true);
    setShowUploadModal(true);
    setUploadProgress(0);
    setUploadedRowsCount(0);
    setUploadStatus("Reading rows and parsing spreadsheet...");

    try {
      // 1. Check sheet-level duplicate name
      const duplicateSheet = await checkDuplicateDataset(baseName) || await checkDuplicateDataset(file.name);
      if (duplicateSheet) {
        setIsSheetDuplicate(true);
        setExistingDataset(duplicateSheet);
      } else {
        setIsSheetDuplicate(false);
        setExistingDataset(null);
      }

      // 2. Parse sample preview
      const previewData = await parseFileForPreview(file);
      setPreview(previewData);

      // 3. Parse full dataset
      const fullRecords = await parseFullDataset(file);
      setParsedRecordsCache(fullRecords);

      setIsParsing(false);
      setUploadStatus("");
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Failed to read Excel file. Please ensure it is a valid .xlsx, .xls, or .csv file.");
      setIsParsing(false);
    }
  };

  // Check duplicate when user types custom sheet name
  const handleSheetNameChange = (val: string) => {
    setCustomSheetName(val);
    if (!val.trim()) return;
    const found = datasets.find(
      (d) => d.fileName.trim().toLowerCase() === val.trim().toLowerCase()
    );
    if (found) {
      setIsSheetDuplicate(true);
      setExistingDataset(found);
    } else {
      setIsSheetDuplicate(false);
      setExistingDataset(null);
    }
  };

  // Open Edit Sheet Modal
  const handleOpenEditDatasetModal = (ds: SurveyDataset) => {
    setEditingDataset(ds);
    setEditDatasetName(ds.fileName);
    setEditDatasetFolderId(ds.folderId || "folder_default");
    setEditErrorMessage(null);
    setShowInlineNewFolderInEdit(false);
    setShowEditDatasetModal(true);
  };

  // Save Edit Sheet Details (Rename and Folder Change)
  const handleSaveEditDataset = async () => {
    if (!editingDataset) return;
    if (!editDatasetName.trim()) {
      setEditErrorMessage("Sheet / Batch name cannot be empty.");
      return;
    }

    setIsUpdatingDataset(true);
    setEditErrorMessage(null);

    try {
      const targetFolder = folders.find((f) => f.id === editDatasetFolderId) || {
        id: "folder_default",
        name: "General Surveys",
      };

      await updateSurveyDataset(editingDataset.id, {
        fileName: editDatasetName.trim(),
        folderId: targetFolder.id,
        folderName: targetFolder.name,
      });

      recordAuditLog({
        action: "EDIT_SHEET",
        actionLabel: "Edited Spreadsheet",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: editDatasetName.trim(),
        targetFolder: targetFolder.name,
        details: `Edited spreadsheet "${editingDataset.fileName}" -> renamed to "${editDatasetName.trim()}" in folder "${targetFolder.name}".`,
      }).catch(() => {});

      setShowEditDatasetModal(false);
      setEditingDataset(null);
      await loadData();
      toast.success(`Sheet updated to "${editDatasetName.trim()}".`, "Sheet Updated");
    } catch (err: any) {
      console.error(err);
      setEditErrorMessage(err.message || "Failed to update sheet details.");
    } finally {
      setIsUpdatingDataset(false);
    }
  };

  // Commit Upload with Folder Selection & Real-Time Progress
  const handleCommitUpload = async () => {
    if (!selectedFile) return;
    if (!customSheetName.trim()) {
      setErrorMessage("Please enter a Sheet / Batch Name. Renaming is mandatory.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(5);
    setUploadedRowsCount(0);
    setUploadStatus("Connecting to database...");

    try {
      // If replacing duplicate sheet, remove previous version
      if (isSheetDuplicate && existingDataset) {
        setUploadStatus("Replacing previous version in database...");
        await deleteSurveyDataset(existingDataset.id);
      }

      const recordsToUpload = parsedRecordsCache;

      if (recordsToUpload.length === 0) {
        setErrorMessage("0 valid rows to upload.");
        setIsUploading(false);
        return;
      }
      
      const targetFolder = folders.find((f) => f.id === targetFolderId) || {
        id: "folder_default",
        name: "General Surveys",
      };

      const finalName = customSheetName.trim();
      setUploadStatus(`Uploading to folder "${targetFolder.name}"...`);

      await saveBeneficiaryRecords(
        recordsToUpload,
        {
          fileName: finalName,
          fileSize: selectedFile.size,
        },
        {
          id: targetFolder.id,
          name: targetFolder.name,
        },
        (uploaded, total, percent) => {
          setUploadedRowsCount(uploaded);
          setUploadProgress(percent);
          setUploadStatus(`Uploading: ${uploaded.toLocaleString()} / ${total.toLocaleString()} rows (${percent}%)`);
        }
      );

      recordAuditLog({
        action: "UPLOAD_SHEET",
        actionLabel: "Uploaded Spreadsheet",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: finalName,
        targetFolder: targetFolder.name,
        details: `Uploaded spreadsheet "${finalName}" (${recordsToUpload.length.toLocaleString()} raw rows) into folder "${targetFolder.name}".`,
      }).catch(() => {});

      try {
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      } catch (e) {}

      toast.success(
        `Successfully uploaded "${finalName}" (${recordsToUpload.length.toLocaleString()} rows) directly to database!`,
        "Upload Successful"
      );

      // Close upload modal
      setShowUploadModal(false);
      setSelectedFile(null);
      setPreview(null);
      setParsedRecordsCache([]);
      setIsUploading(false);
      setUploadStatus("");
      setUploadProgress(0);
      setUploadedRowsCount(0);
      setIsSheetDuplicate(false);
      setExistingDataset(null);
      setShowInlineNewFolder(false);

      // Refresh datasets list
      await loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "An error occurred while uploading survey data to database.");
      setIsUploading(false);
      toast.error(err.message || "Upload failed.", "Upload Error");
    }
  };

  const handleCloseModal = () => {
    if (isUploading) return;
    setShowUploadModal(false);
    setSelectedFile(null);
    setCustomSheetName("");
    setPreview(null);
    setParsedRecordsCache([]);
    setErrorMessage(null);
    setIsSheetDuplicate(false);
    setExistingDataset(null);
    setShowInlineNewFolder(false);
    setUploadProgress(0);
    setUploadedRowsCount(0);
  };

  // Delete dataset confirmation handler
  const confirmDeleteDataset = async () => {
    if (!datasetToDelete) return;
    const name = datasetToDelete.fileName;
    try {
      await deleteSurveyDataset(datasetToDelete.id);
      recordAuditLog({
        action: "DELETE_SHEET",
        actionLabel: "Deleted Spreadsheet",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        targetName: name,
        targetFolder: datasetToDelete.folderName || "General Surveys",
        details: `Deleted spreadsheet "${name}" (${datasetToDelete.totalRecords.toLocaleString()} rows).`,
      }).catch(() => {});
      setDatasetToDelete(null);
      await loadData();
      toast.error(`Dataset "${name}" permanently deleted from database.`, "Dataset Deleted");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete dataset.", "Error");
    }
  };

  // Bulk select and delete handlers
  const handleToggleSelectAll = () => {
    if (selectedDatasetIds.length === filteredDatasets.length && filteredDatasets.length > 0) {
      setSelectedDatasetIds([]);
    } else {
      setSelectedDatasetIds(filteredDatasets.map((d) => d.id));
    }
  };

  const handleToggleSelectDataset = (id: string) => {
    setSelectedDatasetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const confirmBulkDeleteDatasets = async () => {
    if (selectedDatasetIds.length === 0) return;
    setIsBulkDeleting(true);
    const count = selectedDatasetIds.length;
    try {
      await deleteMultipleSurveyDatasets(selectedDatasetIds);
      recordAuditLog({
        action: "BULK_DELETE_SHEETS",
        actionLabel: "Bulk Deleted Spreadsheets",
        adminEmail: user?.email || "admin",
        adminName: user?.name || "Admin",
        details: `Bulk deleted ${count} survey spreadsheets from database.`,
      }).catch(() => {});
      setSelectedDatasetIds([]);
      setShowBulkDeleteModal(false);
      await loadData();
      toast.error(`${count} survey spreadsheets permanently deleted from database.`, "Bulk Delete");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete selected sheets.", "Error");
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDownloadDataset = async (ds: SurveyDataset) => {
    setDownloadingDatasetId(ds.id);
    try {
      const records = await fetchRecordsForDataset(ds.id);
      if (records.length === 0) {
        toast.error(`No rows found for spreadsheet "${ds.fileName}".`, "Download Notice");
        return;
      }

      // Convert records into export rows preserving 1:1 original Excel columns
      const exportRows = records.map((r) => {
        if (r.rawRow && Object.keys(r.rawRow).length > 0) {
          return r.rawRow;
        }
        return {
          "Beneficiary Name": r.beneficiaryName || "",
          "Phone": r.phone || "",
          "Agent Name": r.agentName || "",
          "Call Status": r.callStatus || "",
          "Willingness": r.willingness || "",
          "Slot Confirmed": r.slotConfirmed || "",
          "Preferred Slot Date": r.preferredSlotDate || "",
          "Call Date": r.callDate || "",
          "Age": r.age ?? "",
          "Gender": r.gender || "",
          "Reason": r.reasonForNotAvailing || "",
          "District": r.district || "",
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(exportRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Survey Data");

      let fileName = ds.fileName?.trim() || "Survey_Spreadsheet.xlsx";
      if (!fileName.toLowerCase().endsWith(".xlsx") && !fileName.toLowerCase().endsWith(".xls") && !fileName.toLowerCase().endsWith(".csv")) {
        fileName += ".xlsx";
      }
      if (fileName.toLowerCase().endsWith(".csv")) {
        fileName = fileName.replace(/\.csv$/i, ".xlsx");
      }

      XLSX.writeFile(workbook, fileName);
      recordAuditLog({
        action: "DOWNLOAD_SHEET",
        actionLabel: "Downloaded Spreadsheet",
        adminEmail: user?.email || "user",
        adminName: user?.name || "User",
        targetName: fileName,
        targetFolder: ds.folderName || "General Surveys",
        details: `Downloaded spreadsheet "${fileName}" (${exportRows.length.toLocaleString()} rows).`,
      }).catch(() => {});
      toast.success(`Downloaded "${fileName}" (${exportRows.length.toLocaleString()} rows).`, "Download Ready");
    } catch (err: any) {
      console.error("Download sheet error:", err);
      toast.error(err.message || "Failed to download sheet.", "Download Error");
    } finally {
      setDownloadingDatasetId(null);
    }
  };

  const targetFolderObj = folders.find((f) => f.id === targetFolderId);

  return (
    <AuthGuard pageTitle="Upload">
      {/* Hidden Native File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileSelect(e.target.files[0]);
          }
        }}
        accept=".csv, .xlsx, .xls"
        className="hidden"
      />

      <div className="space-y-4">
        {/* ================= SECTION 1: BEAUTIFUL FOLDER WORKSPACES ================= */}
        <GlassCard className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-700/50">
                <Folder className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Survey Folders & Datasets
                </h2>
              </div>
            </div>

            <button
              onClick={() => handleOpenFolderModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-all cursor-pointer hover:scale-[1.02] self-start sm:self-auto"
            >
              <FolderPlus className="w-4 h-4" />
              <span>New Folder</span>
            </button>
          </div>

          {/* Folder Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {/* "All Files" Card */}
            <div
              onClick={() => setSelectedFolderFilter("all")}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative group flex flex-col justify-between select-none ${
                selectedFolderFilter === "all"
                  ? "bg-blue-50/80 dark:bg-indigo-950/60 border-[#065fd4] ring-2 ring-[#065fd4]/20 shadow-xs"
                  : "bg-slate-50/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-1.5">
                  {activeDefaultFolderId === "all" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700/60 shadow-2xs">
                      <BookmarkCheck className="w-3 h-3 text-amber-600 fill-amber-600" />
                      <span>Default</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMakeDefault("all", "All Files");
                      }}
                      disabled={isSettingDefault}
                      className="p-1 rounded-md text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                      title="Make 'All Files' the system default view"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                    {datasets.length} files
                  </span>
                </div>
              </div>

              <div className="mt-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  All Files
                </h4>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {datasets.reduce((acc, d) => acc + d.totalRecords, 0).toLocaleString()} rows
                </p>
              </div>
            </div>

            {/* User Custom & Default Folders */}
            {folders.map((folder) => {
              const isSelected = selectedFolderFilter === folder.id;
              const stats = folderStats[folder.id] || { count: 0, totalRows: 0 };
              const colorInfo = FOLDER_COLOR_PRESETS.find((c) => c.id === folder.color) || FOLDER_COLOR_PRESETS[0];
              const isThisDefault = folder.isDefault || activeDefaultFolderId === folder.id;

              return (
                <div
                  key={folder.id}
                  onClick={() => {
                    setSelectedFolderFilter(folder.id);
                    setTargetFolderId(folder.id);
                  }}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative group flex flex-col justify-between select-none ${
                    isSelected
                      ? "bg-blue-50/80 dark:bg-indigo-950/60 border-[#065fd4] ring-2 ring-[#065fd4]/20 shadow-xs"
                      : "bg-slate-50/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`p-2 rounded-xl bg-gradient-to-br ${colorInfo.bg} text-white shadow-xs`}>
                      <Folder className="w-4 h-4" />
                    </div>

                    <div className="flex items-center gap-1">
                      {/* Default Badge or Make Default Button */}
                      {isThisDefault ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700/60 shadow-2xs">
                          <BookmarkCheck className="w-3 h-3 text-amber-600 fill-amber-600" />
                          <span>Default</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMakeDefault(folder.id, folder.name);
                          }}
                          disabled={isSettingDefault}
                          className="p-1 rounded-md text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                          title={`Set "${folder.name}" as the sole platform default`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Rename Pencil */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFolderModal(folder);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-[#065fd4] hover:bg-white dark:hover:bg-slate-900 transition-colors"
                        title="Rename folder"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>

                      {/* Delete Folder */}
                      {folder.id !== "folder_default" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setFolderToDelete(folder);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-white dark:hover:bg-slate-900 transition-colors cursor-pointer"
                          title="Delete folder"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate" title={folder.name}>
                      {folder.name}
                    </h4>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mt-0.5">
                      <span>{stats.count} {stats.count === 1 ? "sheet" : "sheets"}</span>
                      <span>{stats.totalRows.toLocaleString()} rows</span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Quick "+ New Folder" Tile */}
            <button
              onClick={() => handleOpenFolderModal()}
              className="p-3.5 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-[#065fd4] dark:hover:border-[#065fd4] bg-transparent hover:bg-blue-50/30 transition-all flex flex-col items-center justify-center text-center space-y-1.5 cursor-pointer group select-none min-h-[95px]"
            >
              <FolderPlus className="w-5 h-5 text-slate-400 group-hover:text-[#065fd4] group-hover:scale-110 transition-all" />
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 group-hover:text-[#065fd4]">
                + New Folder
              </span>
            </button>
          </div>
        </GlassCard>

        {/* ================= SECTION 2: UPLOADED SPREADSHEETS LIST ================= */}
        <GlassCard className="p-4 sm:p-5 space-y-4">
          
          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              {/* Select All Checkbox */}
              {filteredDatasets.length > 0 && (
                <label className="flex items-center gap-2 cursor-pointer select-none bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                  <input
                    type="checkbox"
                    checked={selectedDatasetIds.length === filteredDatasets.length && filteredDatasets.length > 0}
                    onChange={handleToggleSelectAll}
                    className="w-4 h-4 rounded text-[#065fd4] accent-[#065fd4] border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Select All
                  </span>
                </label>
              )}

              {/* If items are selected, show Bulk Action Bar */}
              {selectedDatasetIds.length > 0 ? (
                <div className="flex items-center gap-2 animate-in fade-in">
                  <button
                    type="button"
                    onClick={() => setShowBulkDeleteModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-all cursor-pointer hover:scale-[1.02]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({selectedDatasetIds.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDatasetIds([])}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer font-medium underline"
                  >
                    Deselect All
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Uploaded Survey Spreadsheets</span>
                      {selectedFolderFilter !== "all" && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 text-xs font-bold">
                          📁 {folders.find((f) => f.id === selectedFolderFilter)?.name || "Folder"}
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      {filteredDatasets.length} {filteredDatasets.length === 1 ? "sheet" : "sheets"} displayed
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Search and Upload Buttons */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search sheets..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                />
              </div>

              {/* Primary Upload Excel Button */}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-sm transition-all cursor-pointer hover:scale-[1.02]"
              >
                <Plus className="w-4 h-4" />
                <span>Upload New Excel / CSV Sheet</span>
              </button>

              {/* Refresh Button */}
              <button
                onClick={loadData}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Refresh sheet list"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDatasets ? "animate-spin text-[#065fd4]" : ""}`} />
              </button>
            </div>
          </div>

          {/* Datasets Table / List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-850">
            {filteredDatasets.map((ds) => {
              const isSelected = selectedDatasetIds.includes(ds.id);
              const dateStr = new Date(ds.uploadedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <div
                  key={ds.id}
                  className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors rounded-2xl px-2.5 ${
                    isSelected ? "bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40" : "hover:bg-slate-50/50 dark:hover:bg-slate-850/40"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="pt-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectDataset(ds.id)}
                        className="w-4 h-4 rounded text-[#065fd4] accent-[#065fd4] border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 shrink-0">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate" title={ds.fileName}>
                          {ds.fileName}
                        </h4>
                        <span className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 text-[10px] font-bold">
                          <Folder className="w-2.5 h-2.5 text-amber-500" />
                          <span>{ds.folderName || "General Surveys"}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 flex-wrap font-mono">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {dateStr}
                        </span>
                        <span>&bull;</span>
                        <span>{(ds.fileSize / 1024).toFixed(1)} KB</span>
                        <span>&bull;</span>
                        <span className="text-[#065fd4] dark:text-indigo-400 font-bold">{ds.totalRecords.toLocaleString()} Raw Rows</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono shrink-0 pl-7 sm:pl-0">
                    {/* View Data in Survey Data */}
                    <Link
                      href={`/survey-data?folder=${ds.folderId || "folder_default"}&dataset=${ds.id}`}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors shadow-2xs"
                      title="Explore data in table"
                    >
                      View Data
                    </Link>

                    {/* Edit Sheet Name & Folder Button */}
                    <button
                      type="button"
                      onClick={() => handleOpenEditDatasetModal(ds)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700/50 text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
                      title="Rename sheet or move to another folder"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>

                    {/* Download Original Sheet Button */}
                    <button
                      type="button"
                      onClick={() => handleDownloadDataset(ds)}
                      disabled={downloadingDatasetId === ds.id}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700/50 text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                      title={`Download original "${ds.fileName}" spreadsheet`}
                    >
                      {downloadingDatasetId === ds.id ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" />
                      ) : (
                        <Download className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <span>Download</span>
                    </button>

                    {/* Delete Sheet Button */}
                    <button
                      type="button"
                      onClick={() => setDatasetToDelete(ds)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      title="Delete this survey file from database"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredDatasets.length === 0 && (
              <div className="text-center py-12 text-slate-400 space-y-3">
                <UploadCloud className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-medium">
                  {selectedFolderFilter !== "all"
                    ? "No survey sheets in this folder yet. Click \"Upload New Excel / CSV Sheet\" to add data here."
                    : "No survey sheets uploaded yet. Click \"Upload New Excel / CSV Sheet\" above to begin."}
                </p>
              </div>
            )}
          </div>
        </GlassCard>

        {/* ================= MODAL 1: CREATE OR EDIT FOLDER MODAL ================= */}
        {showFolderModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderPlus className="w-5 h-5 text-amber-500" />
                  {editingFolder ? "Rename Survey Folder" : "Create Survey Folder"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowFolderModal(false);
                    setEditingFolder(null);
                  }}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitFolderModal} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Folder Name *
                  </label>
                  <input
                    type="text"
                    value={folderNameInput}
                    onChange={(e) => setFolderNameInput(e.target.value)}
                    placeholder="e.g. Beneficiary August Outreach"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={folderDescInput}
                    onChange={(e) => setFolderDescInput(e.target.value)}
                    placeholder="e.g. Telecaller records & surveys"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#065fd4]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Folder Theme Color
                  </label>
                  <div className="flex items-center gap-2">
                    {FOLDER_COLOR_PRESETS.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => setFolderColorInput(col.id)}
                        className={`w-7 h-7 rounded-xl bg-gradient-to-br ${col.bg} transition-transform flex items-center justify-center text-white ${
                          folderColorInput === col.id ? "scale-110 ring-2 ring-offset-2 ring-[#065fd4]" : "opacity-70 hover:opacity-100"
                        }`}
                        title={col.name}
                      >
                        {folderColorInput === col.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFolderModal(false);
                      setEditingFolder(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingFolder || !folderNameInput.trim()}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingFolder ? "Saving..." : editingFolder ? "Save Changes" : "Create Folder"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================= MODAL: EDIT SHEET DETAILS (RENAME & MOVE FOLDER) ================= */}
        {showEditDatasetModal && editingDataset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
              
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Edit Sheet Details
                    </h3>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Rename sheet or move to another folder
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowEditDatasetModal(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Error Message */}
              {editErrorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-medium">{editErrorMessage}</span>
                </div>
              )}

              {/* 1. Target Folder Choice */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50">
                <div className="flex items-center justify-between text-xs font-bold text-amber-950 dark:text-amber-200">
                  <span className="flex items-center gap-1.5">
                    <Folder className="w-4 h-4 text-amber-600" />
                    Folder Location:
                  </span>

                  {!showInlineNewFolderInEdit && (
                    <button
                      type="button"
                      onClick={() => setShowInlineNewFolderInEdit(true)}
                      className="text-[11px] font-bold text-[#065fd4] dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>+ New Folder</span>
                    </button>
                  )}
                </div>

                {!showInlineNewFolderInEdit ? (
                  <select
                    value={editDatasetFolderId}
                    onChange={(e) => setEditDatasetFolderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-900 dark:text-white focus:outline-hidden cursor-pointer shadow-xs"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        📁 {f.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={inlineFolderNameInEdit}
                      onChange={(e) => setInlineFolderNameInEdit(e.target.value)}
                      placeholder="Enter new folder name..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-bold text-slate-900 dark:text-white focus:outline-hidden"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineFolderInEdit}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInlineNewFolderInEdit(false)}
                      className="p-1.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Sheet Rename Field */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Edit3 className="w-3.5 h-3.5 text-[#065fd4]" />
                  <span>Sheet / Batch Name</span>
                  <span className="text-rose-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  value={editDatasetName}
                  onChange={(e) => setEditDatasetName(e.target.value)}
                  placeholder="e.g. Beneficiary Survey Pivot Report_31 Aug"
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4] transition-colors"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowEditDatasetModal(false)}
                  disabled={isUpdatingDataset}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSaveEditDataset}
                  disabled={isUpdatingDataset || !editDatasetName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#16a34a] hover:bg-green-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  {isUpdatingDataset ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= MODAL: STREAMLINED UPLOAD SURVEY SHEET ================= */}
        {showUploadModal && selectedFile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl space-y-4">
              
              {/* Modal Title */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Upload & Rename Survey Sheet
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      {selectedFile.name} &bull; {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isUploading}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-medium">{errorMessage}</span>
                </div>
              )}

              {/* 1. Target Folder Choice & Inline Creation Option */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50">
                <div className="flex items-center justify-between text-xs font-bold text-amber-950 dark:text-amber-200">
                  <span className="flex items-center gap-1.5">
                    <Folder className="w-4 h-4 text-amber-600" />
                    Select Destination Folder:
                  </span>

                  {!showInlineNewFolder && !isUploading && (
                    <button
                      type="button"
                      onClick={() => setShowInlineNewFolder(true)}
                      className="text-[11px] font-bold text-[#065fd4] dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>+ Create Folder</span>
                    </button>
                  )}
                </div>

                {!showInlineNewFolder ? (
                  <select
                    value={targetFolderId}
                    onChange={(e) => setTargetFolderId(e.target.value)}
                    disabled={isUploading}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-900 dark:text-white focus:outline-hidden cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        📁 {f.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={inlineFolderName}
                      onChange={(e) => setInlineFolderName(e.target.value)}
                      placeholder="Enter new folder name..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-bold text-slate-900 dark:text-white focus:outline-hidden"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineFolder}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInlineNewFolder(false)}
                      className="p-1.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Mandatory Sheet Rename Field */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Edit3 className="w-3.5 h-3.5 text-[#065fd4]" />
                  <span>Rename Sheet / Batch Name</span>
                  <span className="text-rose-500 font-bold">* (Mandatory)</span>
                </label>
                <input
                  type="text"
                  value={customSheetName}
                  onChange={(e) => handleSheetNameChange(e.target.value)}
                  disabled={isUploading}
                  placeholder="e.g. Beneficiary Outreach - August 28 Batch"
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#065fd4] transition-colors disabled:opacity-50"
                />
              </div>

              {/* Sheet-level Duplicate Warning */}
              {isSheetDuplicate && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold">Duplicate Dataset Warning</div>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      A batch named <strong>"{existingDataset?.fileName}"</strong> already exists. Uploading will replace the previous version.
                    </p>
                  </div>
                </div>
              )}

              {/* Clean Row Count Summary Box */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Total Rows Detected:
                  </span>
                </div>
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                  {parsedRecordsCache.length.toLocaleString()} Rows
                </span>
              </div>

              {/* Live Upload Progress Bar */}
              {isUploading && (
                <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-950 dark:text-emerald-200">
                    <span className="flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
                      <span>{uploadStatus || `Uploading: ${uploadedRowsCount} / ${parsedRecordsCache.length} rows (${uploadProgress}%)`}</span>
                    </span>
                    <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-xs">
                      {uploadProgress}%
                    </span>
                  </div>

                  {/* Progress Bar Track with Green Fill */}
                  <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden p-0.5 shadow-inner">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-200 ease-out shadow-xs"
                      style={{ width: `${Math.max(5, uploadProgress)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-mono pt-0.5">
                    <span>
                      {uploadedRowsCount > 0
                        ? `Rows saved: ${uploadedRowsCount.toLocaleString()} / ${parsedRecordsCache.length.toLocaleString()}`
                        : "Connecting to database..."}
                    </span>
                    <span className="font-bold">Database Storage</span>
                  </div>
                </div>
              )}

              {/* Action Buttons: Cancel and Green Upload Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isUploading}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors order-last sm:order-first cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>

                {/* Single Clean Green Upload Button */}
                <button
                  type="button"
                  onClick={handleCommitUpload}
                  disabled={isUploading || !customSheetName.trim() || isParsing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#16a34a] hover:bg-green-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50"
                  title="Upload all rows to selected folder"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{uploadProgress}% ({uploadedRowsCount.toLocaleString()} / {parsedRecordsCache.length.toLocaleString()})</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" />
                      <span>Upload to 📁 {targetFolderObj?.name || "Folder"} ({parsedRecordsCache.length.toLocaleString()} Rows)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Modal: Delete Dataset */}
        <ConfirmModal
          isOpen={Boolean(datasetToDelete)}
          title="Delete Survey Spreadsheet"
          message={`Are you sure you want to permanently delete spreadsheet "${datasetToDelete?.fileName}"? All ${datasetToDelete?.totalRecords.toLocaleString()} associated records will be deleted from the database.`}
          confirmText="Delete Dataset"
          cancelText="Cancel"
          type="danger"
          onConfirm={confirmDeleteDataset}
          onCancel={() => setDatasetToDelete(null)}
        />

        {/* Confirmation Modal: Bulk Delete Datasets */}
        <ConfirmModal
          isOpen={showBulkDeleteModal}
          title="Bulk Delete Survey Spreadsheets"
          message={`Are you sure you want to permanently delete ${selectedDatasetIds.length} selected survey spreadsheet${selectedDatasetIds.length > 1 ? "s" : ""}? All associated records will be permanently removed from the database.`}
          confirmText={isBulkDeleting ? "Deleting..." : `Delete ${selectedDatasetIds.length} Spreadsheet${selectedDatasetIds.length > 1 ? "s" : ""}`}
          cancelText="Cancel"
          type="danger"
          onConfirm={confirmBulkDeleteDatasets}
          onCancel={() => setShowBulkDeleteModal(false)}
        />

        {/* Confirmation Modal: Delete Folder */}
        <ConfirmModal
          isOpen={Boolean(folderToDelete)}
          title="Delete Survey Folder"
          message={`Are you sure you want to delete the folder "${folderToDelete?.name}" from the database?`}
          confirmText="Delete Folder"
          cancelText="Cancel"
          type="danger"
          onConfirm={confirmDeleteFolder}
          onCancel={() => setFolderToDelete(null)}
        />
      </div>
    </AuthGuard>
  );
}
