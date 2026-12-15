"use client";

import React from "react";

const ShimmerBlock = ({ className = "" }: { className?: string }) => (
  <div
    className={`rounded-lg bg-slate-200/75 dark:bg-slate-800/75 animate-pulse ${className}`}
  />
);

/**
 * 1. Main Overview & Dashboard Skeleton (Simple, Clean & Minimal)
 */
export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-4">
      {/* Top Filter Bar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="flex items-center gap-2">
          <ShimmerBlock className="h-9 w-36 rounded-xl" />
          <ShimmerBlock className="h-9 w-36 rounded-xl" />
        </div>
        <ShimmerBlock className="h-9 w-32 rounded-xl" />
      </div>

      {/* 3 Main Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShimmerBlock className="w-9 h-9 rounded-xl" />
                <ShimmerBlock className="h-4 w-28" />
              </div>
              <ShimmerBlock className="h-5 w-14 rounded-full" />
            </div>
            <ShimmerBlock className="h-9 w-32 rounded-xl" />
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
              <ShimmerBlock className="h-12 rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
              <ShimmerBlock className="h-12 rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
            </div>
          </div>
        ))}
      </div>

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 shadow-2xs"
          >
            <ShimmerBlock className="h-3 w-20" />
            <ShimmerBlock className="h-6 w-16 rounded-lg" />
          </div>
        ))}
      </div>

      {/* 2 Chart Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-2xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/70">
              <ShimmerBlock className="h-4 w-44" />
              <ShimmerBlock className="h-5 w-20 rounded-full" />
            </div>
            <ShimmerBlock className="h-52 w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * 2. Table / Records Skeleton
 */
export const TableSkeleton: React.FC = () => {
  return (
    <div className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-2xs">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/70">
        <ShimmerBlock className="h-5 w-44" />
        <ShimmerBlock className="h-8 w-52 rounded-xl" />
      </div>
      <div className="space-y-2.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <ShimmerBlock
            key={i}
            className="h-11 w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/40"
          />
        ))}
      </div>
    </div>
  );
};

/**
 * 3. Agents Cards Skeleton
 */
export const AgentsSkeleton: React.FC = () => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <ShimmerBlock className="w-10 h-10 rounded-full shrink-0" />
            <div className="space-y-2 flex-1">
              <ShimmerBlock className="h-4 w-32" />
              <ShimmerBlock className="h-3 w-20" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/70">
            <ShimmerBlock className="h-10 rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
            <ShimmerBlock className="h-10 rounded-xl bg-slate-100/80 dark:bg-slate-800/40" />
          </div>
        </div>
      ))}
    </div>
  );
};
