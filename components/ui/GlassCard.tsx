"use client";

import React, { ReactNode } from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  glow?: "none" | "indigo" | "cyan" | "emerald" | "amber" | "rose" | "purple";
  hoverEffect?: boolean;
  onClick?: () => void;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className,
  glow = "none",
  hoverEffect = false,
  onClick,
  ...rest
}) => {
  const glowStyles = {
    none: "border-slate-200 dark:border-slate-800",
    indigo: "border-blue-200 dark:border-indigo-800",
    cyan: "border-sky-200 dark:border-cyan-800",
    emerald: "border-emerald-200 dark:border-emerald-800",
    amber: "border-amber-200 dark:border-amber-800",
    rose: "border-rose-200 dark:border-rose-800",
    purple: "border-purple-200 dark:border-purple-800",
  };

  return (
    <div
      onClick={onClick}
      {...rest}
      className={twMerge(
        clsx(
          "rounded-2xl border transition-colors duration-150 relative min-w-0 max-w-full bg-white dark:bg-[#0f172a] shadow-xs",
          glowStyles[glow],
          hoverEffect && "hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm cursor-pointer",
          className
        )
      )}
    >
      {children}
    </div>
  );
};
