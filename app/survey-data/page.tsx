"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BeneficiaryRecord, SurveyDataset, SurveyFolder } from "@/lib/types";
import {
  fetchBeneficiaryRecords,
  fetchFolders,
  fetchSurveyDatasets,
  getGlobalDefaultScope,
} from "@/lib/firestoreService";
import { DynamicSurveyTable } from "@/components/table/DynamicSurveyTable";
import { TableSkeleton } from "@/components/ui/DashboardSkeleton";
import { AuthGuard } from "@/components/auth/AuthGuard";

function ExplorerContent() {
  const searchParams = useSearchParams();
  const folderParam = searchParams.get("folder") || "";
  const datasetParam = searchParams.get("dataset") || "";
  const queryParam = searchParams.get("q") || "";

  const [records, setRecords] = useState<BeneficiaryRecord[]>([]);
  const [folders, setFolders] = useState<SurveyFolder[]>([]);
  const [datasets, setDatasets] = useState<SurveyDataset[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string>(folderParam || "all");
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | string[]>(datasetParam ? [datasetParam] : ["all"]);
  const [loading, setLoading] = useState(true);

  const loadData = async (forceRefresh: boolean = false, isBackground: boolean = false) => {
    if (!isBackground) setLoading(true);
    const [recData, folderData, datasetData, defaultScope] = await Promise.all([
      fetchBeneficiaryRecords(forceRefresh),
      fetchFolders(forceRefresh),
      fetchSurveyDatasets(forceRefresh),
      getGlobalDefaultScope(),
    ]);
    setRecords(recData);
    setFolders(folderData);
    setDatasets(datasetData);

    if (!folderParam && !datasetParam && defaultScope) {
      if (defaultScope.folderIds && defaultScope.folderIds.length > 0) {
        setSelectedFolderId(defaultScope.folderIds[0]);
      }
      if (defaultScope.datasetIds && defaultScope.datasetIds.length > 0) {
        setSelectedDatasetId(defaultScope.datasetIds);
      }
    }

    if (!isBackground) setLoading(false);
  };

  useEffect(() => {
    loadData();

    const handleUpdate = () => {
      loadData(true, true); // Silent background reload without skeleton flicker
    };
    const handleDefaultScopeUpdate = (e: any) => {
      if (e.detail && !folderParam && !datasetParam) {
        if (Array.isArray(e.detail.folderIds) && e.detail.folderIds[0]) setSelectedFolderId(e.detail.folderIds[0]);
        if (Array.isArray(e.detail.datasetIds)) setSelectedDatasetId(e.detail.datasetIds);
      }
    };

    window.addEventListener("ekms_records_updated", handleUpdate);
    window.addEventListener("ekms_folders_updated", handleUpdate);
    window.addEventListener("ekms_default_scope_updated", handleDefaultScopeUpdate);

    return () => {
      window.removeEventListener("ekms_records_updated", handleUpdate);
      window.removeEventListener("ekms_folders_updated", handleUpdate);
      window.removeEventListener("ekms_default_scope_updated", handleDefaultScopeUpdate);
    };
  }, []);

  // Sync if URL search params change
  useEffect(() => {
    if (folderParam) setSelectedFolderId(folderParam);
    if (datasetParam) setSelectedDatasetId([datasetParam]);
  }, [folderParam, datasetParam]);

  return (
    <div className="space-y-4">
      {loading ? (
        <TableSkeleton />
      ) : (
        <DynamicSurveyTable
          records={records}
          folders={folders}
          datasets={datasets}
          selectedFolderId={selectedFolderId}
          onSelectFolder={setSelectedFolderId}
          selectedDatasetId={selectedDatasetId}
          onSelectDataset={setSelectedDatasetId}
          onRefresh={() => loadData(true)}
        />
      )}
    </div>
  );
}

export default function SurveyDataPage() {
  return (
    <AuthGuard pageTitle="Survey Data">
      <Suspense fallback={<TableSkeleton />}>
        <ExplorerContent />
      </Suspense>
    </AuthGuard>
  );
}
