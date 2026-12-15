"use client";

import React, { useState, useRef } from "react";
import confetti from "canvas-confetti";
import { BeneficiaryRecord, IngestionPreview } from "@/lib/types";
import { parseFileForPreview, parseFullDataset } from "@/lib/parser";
import { saveBeneficiaryRecords, clearAllDatabase } from "@/lib/firestoreService";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FolderOpen,
  ArrowRight,
  Trash2,
} from "lucide-react";

interface FileDropzoneProps {
  onIngestionSuccess?: (records: BeneficiaryRecord[]) => void;
  onClearAll?: () => void;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({ onIngestionSuccess, onClearAll }) => {
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<IngestionPreview | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStatus, setProgressStatus] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File) => {
    setErrorMsg(null);
    setSuccessCount(null);
    setSelectedFile(file);
    setIsProcessing(true);
    setProgressStatus("Inspecting Excel/CSV file...");

    try {
      const previewResult = await parseFileForPreview(file);
      setPreview(previewResult);
      setIsProcessing(false);
      setProgressStatus("");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to parse spreadsheet file.");
      setIsProcessing(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleCommitIngestion = async () => {
    if (!selectedFile) return;

    setIsProcessing(true);
    setProgressStatus("Parsing survey records and preserving columns...");

    try {
      const parsedRecords = await parseFullDataset(selectedFile);
      
      setProgressStatus(`Saving ${parsedRecords.length.toLocaleString()} records to Firebase...`);
      
      await saveBeneficiaryRecords(parsedRecords, {
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
      });

      try {
        confetti({
          particleCount: 70,
          spread: 60,
          origin: { y: 0.6 },
        });
      } catch (e) {
        // ignore
      }

      setSuccessCount(parsedRecords.length);
      setIsProcessing(false);
      setProgressStatus("");

      if (onIngestionSuccess) {
        onIngestionSuccess(parsedRecords);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An error occurred while uploading survey data.");
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreview(null);
    setErrorMsg(null);
    setSuccessCount(null);
  };

  const handleExecuteClearAll = async () => {
    await clearAllDatabase();
    setShowClearConfirm(false);
    handleReset();
    if (onClearAll) onClearAll();
  };

  return (
    <div className="space-y-4">
      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFileChange(e.target.files[0]);
          }
        }}
        accept=".csv, .xlsx, .xls"
        className="hidden"
      />

      {/* Main Upload Box */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm">
        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <div className="flex-1 font-medium">{errorMsg}</div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700 font-bold">&times;</button>
          </div>
        )}

        {successCount !== null ? (
          /* Upload Success Screen */
          <div className="text-center py-5 space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Upload & Sync Successful!
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Stored <strong className="text-emerald-600 dark:text-emerald-400">{successCount.toLocaleString()}</strong> survey records in Firebase Cloud Firestore.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload Another Excel File</span>
              </button>

              <a
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 transition-colors"
              >
                <span>View Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : preview ? (
          /* File Preview Screen */
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-sm">
                    {selectedFile?.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {preview.totalEstimatedRows.toLocaleString()} rows detected &bull; {selectedFile ? (selectedFile.size / 1024).toFixed(1) : 0} KB
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleReset}
                  disabled={isProcessing}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCommitIngestion}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#16a34a] hover:bg-green-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{progressStatus || "Uploading to Firebase..."}</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Confirm & Upload to Firebase Cloud</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Preview Table */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Sample Rows Preview (First 5 Rows):
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-48">
                <table className="w-full text-left text-[11px] font-mono">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 sticky top-0">
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      {preview.headers.map((h, i) => (
                        <th key={i} className="p-2 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {preview.sampleRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        {preview.headers.map((h, cIdx) => (
                          <td key={cIdx} className="p-2 whitespace-nowrap text-slate-800 dark:text-slate-200">
                            {String(row[h] || "-")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* Default Upload Screen */
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 sm:p-12 text-center transition-all ${
              dragOver
                ? "border-[#065fd4] bg-blue-50/60 dark:bg-indigo-950/40"
                : "border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 hover:border-[#065fd4]"
            }`}
          >
            <div className="max-w-sm mx-auto space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-indigo-950 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-800 flex items-center justify-center mx-auto shadow-xs">
                <UploadCloud className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Upload Beneficiary Survey Spreadsheet
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Drag and drop your Excel (.xlsx, .xls) or CSV (.csv) file here
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#065fd4] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Choose Excel File</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Wipe Database Action Bar */}
      <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between">
        <div className="text-xs text-slate-500">
          Database Management: Clean slate or wipe all records
        </div>
        {showClearConfirm ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-rose-600 font-bold">Permanently erase all data?</span>
            <button
              onClick={handleExecuteClearAll}
              className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              Yes, Delete All Data
            </button>
            <button
              onClick={() => setShowClearConfirm(false)}
              className="px-3 py-1 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowClearConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Wipe All Datasets from Firebase</span>
          </button>
        )}
      </div>
    </div>
  );
};
