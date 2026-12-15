"use client";

import React from "react";
import { CallStatus, SlotConfirmedStatus, WillingnessStatus } from "@/lib/types";

interface BadgeProps {
  status: CallStatus | WillingnessStatus | SlotConfirmedStatus | string;
  variant?: "callStatus" | "willingness" | "slot" | "generic";
  size?: "sm" | "md";
}

export const Badge: React.FC<BadgeProps> = ({ status, variant = "generic", size = "sm" }) => {
  const sizeClasses = size === "sm" ? "text-xs px-2.5 py-0.5" : "text-sm px-3 py-1";

  // Compute color based on value
  let styleClasses = "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/60";

  const lower = String(status).toLowerCase();

  if (lower === "connected" || lower === "yes" || lower === "confirmed" || lower === "processed") {
    styleClasses = "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30";
  } else if (lower === "callback later" || lower === "pending" || lower === "processing" || lower === "busy") {
    styleClasses = "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30";
  } else if (lower === "not reachable" || lower === "switched off" || lower === "no" || lower === "declined" || lower === "error") {
    styleClasses = "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30";
  } else if (lower === "call disconnected" || lower === "wrong number" || lower === "invalid number") {
    styleClasses = "bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-500/30";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border backdrop-blur-md transition-all ${sizeClasses} ${styleClasses}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {status}
    </span>
  );
};
