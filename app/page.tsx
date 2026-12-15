"use client";

import React, { Suspense } from "react";
import { DashboardSkeleton } from "@/components/ui/DashboardSkeleton";
import ExecutiveDashboard from "@/components/dashboard/ExecutiveDashboard";

export default function MasterDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ExecutiveDashboard isAdminDashboard={true} />
    </Suspense>
  );
}
