"use client";

import React, { useState } from "react";
import { SurveyDataset } from "@/lib/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { deleteSurveyDataset, clearAllDatabase } from "@/lib/firestoreService";
import { FileSpreadsheet, Calendar, Database, Trash2, Check, X } from "lucide-react";

interface DatasetHistoryListProps {
  datasets: SurveyDataset[];
  onRefresh?: () => void;
}

export const DatasetHistoryList: React.FC<DatasetHistoryListProps> = ({ datasets, onRefresh }) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  const handleDelete = async (datasetId: string) => {
    await deleteSurveyDataset(datasetId);
    setDeletingId(null);
    if (onRefresh) onRefresh();
  };

  const handleClearAll = async () => {
    await clearAllDatabase();
    setClearingAll(false);
    if (onRefresh) onRefresh();
  };

  return (
    <GlassCard className="p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-[#065fd4] dark:text-indigo-400" />
            Uploaded Survey Files & Batches
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {datasets.length > 0 && (
            clearingAll ? (
              <div className="flex items-center gap-1.5 text-xs bg-rose-50 dark:bg-rose-950/60 p-1 rounded-lg border border-rose-200">
                <span className="text-rose-600 font-bold px-1">Delete all?</span>
                <button
                  onClick={handleClearAll}
                  className="px-2 py-0.5 bg-rose-600 text-white rounded font-bold hover:bg-rose-700 transition-colors"
                >
                  Yes
                </button>
                <button
                  onClick={() => setClearingAll(false)}
                  className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setClearingAll(true)}
                className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 flex items-center gap-1 font-semibold px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Batches</span>
              </button>
            )
          )}
          <span className="text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700">
            {datasets.length} Batches
          </span>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-850">
        {datasets.map((ds) => {
          const dateStr = new Date(ds.uploadedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          const connectionRate = ds.totalRecords > 0 ? ((ds.connectedCount / ds.totalRecords) * 100).toFixed(1) : "0";

          return (
            <div key={ds.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-indigo-950/60 text-[#065fd4] dark:text-indigo-400 border border-blue-200 dark:border-indigo-500/30 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate" title={ds.fileName}>
                    {ds.fileName}
                  </h4>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap font-mono">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {dateStr}
                    </span>
                    <span>&bull;</span>
                    <span>{(ds.fileSize / 1024).toFixed(1)} KB</span>
                    <span>&bull;</span>
                    <span className="text-[#065fd4] dark:text-indigo-400 font-semibold">{ds.totalRecords.toLocaleString()} Rows</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono shrink-0">
                <div className="text-right hidden sm:block">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">{ds.slotConfirmedCount} Bookings</span>
                  <p className="text-[10px] text-slate-500">{connectionRate}% Answered</p>
                </div>
                <Badge status={ds.status} size="sm" />
                
                {deletingId === ds.id ? (
                  <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950 p-1 rounded-lg border border-rose-300">
                    <button
                      onClick={() => handleDelete(ds.id)}
                      className="p-1 bg-rose-600 text-white rounded hover:bg-rose-700 font-bold"
                      title="Confirm Delete"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeletingId(null)}
                      className="p-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded"
                      title="Cancel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeletingId(ds.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    title="Delete this survey file"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {datasets.length === 0 && (
          <div className="text-center py-8 text-slate-400 text-xs">
            No survey files uploaded yet. Choose an Excel or CSV file above to begin.
          </div>
        )}
      </div>
    </GlassCard>
  );
};
