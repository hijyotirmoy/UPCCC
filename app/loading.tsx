import React from "react";
import { DashboardSkeleton } from "@/components/ui/DashboardSkeleton";

export default function Loading() {
  return (
    <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-5 py-4 animate-in fade-in duration-150">
      <DashboardSkeleton />
    </div>
  );
}
