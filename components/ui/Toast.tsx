"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={() => onDismiss(toast.id)} />
      ))}
    </div>
  );
};

const ToastCard: React.FC<{ toast: ToastItem; onDismiss: () => void }> = ({ toast, onDismiss }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Trigger entrance animation
    const enterTimer = setTimeout(() => setIsVisible(true), 10);
    
    // Auto-dismiss timer
    const dismissTimer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onDismiss, 300); // Allow exit animation to complete
    }, toast.duration || 3500);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(dismissTimer);
    };
  }, [toast, onDismiss]);

  const config = {
    success: {
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
      border: "border-emerald-300 dark:border-emerald-800/80",
      bg: "bg-white/95 dark:bg-slate-900/95 shadow-emerald-500/10",
      badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      defaultTitle: "Success",
    },
    error: {
      icon: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
      border: "border-rose-300 dark:border-rose-800/80",
      bg: "bg-white/95 dark:bg-slate-900/95 shadow-rose-500/10",
      badge: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
      defaultTitle: "Deleted / Removed",
    },
    warning: {
      icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
      border: "border-amber-300 dark:border-amber-800/80",
      bg: "bg-white/95 dark:bg-slate-900/95 shadow-amber-500/10",
      badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
      defaultTitle: "Notice",
    },
    info: {
      icon: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
      border: "border-blue-300 dark:border-blue-800/80",
      bg: "bg-white/95 dark:bg-slate-900/95 shadow-blue-500/10",
      badge: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
      defaultTitle: "Update",
    },
  }[toast.type];

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border shadow-xl backdrop-blur-md transition-all duration-300 transform ${
        config.bg
      } ${config.border} ${
        isVisible ? "translate-y-0 opacity-100 scale-100" : "translate-y-4 opacity-0 scale-95"
      }`}
    >
      <div className="pt-0.5">{config.icon}</div>
      <div className="flex-1 min-w-0 pr-1">
        <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
          {toast.title || config.defaultTitle}
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed break-words">
          {toast.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          setIsVisible(false);
          setTimeout(onDismiss, 300);
        }}
        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        aria-label="Close notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
