"use client";

import React, { Suspense } from "react";
import { DashboardSkeleton } from "@/components/ui/DashboardSkeleton";
import ExecutiveDashboard from "@/components/dashboard/ExecutiveDashboard";

export default function OldDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ExecutiveDashboard isAdminDashboard={false} />
    </Suspense>
  );
}
