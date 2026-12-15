"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search, X } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export interface DropdownOption {
  value: string | number;
  label: string;
  subLabel?: string;
  icon?: React.ReactNode;
  badge?: string | number;
  color?: string;
}

export interface CustomDropdownProps {
  value: string | number | (string | number)[];
  onChange: (value: any) => void;
  options: DropdownOption[];
  icon?: React.ReactNode;
  prefix?: string;
  placeholder?: string;
  theme?: "amber" | "emerald" | "blue" | "neutral" | "rose" | "purple";
  className?: string;
  dropdownWidth?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  align?: "left" | "right";
  isMulti?: boolean;
}

const themeStyles = {
  amber: {
    trigger:
      "bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70 text-amber-950 dark:text-amber-100 hover:border-amber-400 dark:hover:border-amber-600 focus:ring-amber-500/20",
    prefix: "text-amber-800 dark:text-amber-300 font-bold",
    activeItem: "bg-amber-100/90 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-bold",
    check: "text-amber-600 dark:text-amber-400",
  },
  emerald: {
    trigger:
      "bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/70 text-emerald-950 dark:text-emerald-100 hover:border-emerald-400 dark:hover:border-emerald-600 focus:ring-emerald-500/20",
    prefix: "text-emerald-800 dark:text-emerald-300 font-bold",
    activeItem: "bg-emerald-100/90 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 font-bold",
    check: "text-emerald-600 dark:text-emerald-400",
  },
  blue: {
    trigger:
      "bg-blue-50/90 dark:bg-indigo-950/50 border-blue-300 dark:border-indigo-700/70 text-blue-950 dark:text-indigo-100 hover:border-blue-400 dark:hover:border-indigo-600 focus:ring-blue-500/20",
    prefix: "text-[#065fd4] dark:text-indigo-300 font-bold",
    activeItem: "bg-blue-100/90 dark:bg-indigo-900/40 text-[#065fd4] dark:text-indigo-300 font-bold",
    check: "text-[#065fd4] dark:text-indigo-400",
  },
  neutral: {
    trigger:
      "bg-white/90 dark:bg-slate-900/90 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600 focus:ring-slate-500/20",
    prefix: "text-slate-600 dark:text-slate-400 font-bold",
    activeItem: "bg-slate-100 dark:bg-slate-800 text-[#065fd4] dark:text-indigo-400 font-bold",
    check: "text-[#065fd4] dark:text-indigo-400",
  },
  rose: {
    trigger:
      "bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/70 text-rose-950 dark:text-rose-100 hover:border-rose-400 dark:hover:border-rose-600 focus:ring-rose-500/20",
    prefix: "text-rose-800 dark:text-rose-300 font-bold",
    activeItem: "bg-rose-100/90 dark:bg-rose-900/40 text-rose-900 dark:text-rose-200 font-bold",
    check: "text-rose-600 dark:text-rose-400",
  },
  purple: {
    trigger:
      "bg-purple-50/90 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700/70 text-purple-950 dark:text-purple-100 hover:border-purple-400 dark:hover:border-purple-600 focus:ring-purple-500/20",
    prefix: "text-purple-800 dark:text-purple-300 font-bold",
    activeItem: "bg-purple-100/90 dark:bg-purple-900/40 text-purple-900 dark:text-purple-200 font-bold",
    check: "text-purple-600 dark:text-purple-400",
  },
};

export const CustomDropdown: React.FC<CustomDropdownProps> = ({
  value,
  onChange,
  options,
  icon,
  prefix,
  placeholder = "Select option...",
  theme = "neutral",
  className,
  dropdownWidth,
  searchable,
  searchPlaceholder = "Search options...",
  disabled = false,
  align = "left",
  isMulti = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [mounted, setMounted] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = themeStyles[theme] || themeStyles.neutral;

  // Selected values array normalized
  const selectedValues = useMemo<string[]>(() => {
    if (isMulti) {
      if (Array.isArray(value)) return value.map(String).filter((v) => v !== "all");
      if (value === undefined || value === null || value === "") return [];
      return [String(value)].filter((v) => v !== "all");
    }
    return [String(value)];
  }, [isMulti, value]);

  // All valid option values for multi-select
  const allOptionValues = useMemo(() => {
    return options.map((o) => String(o.value)).filter((v) => v !== "all");
  }, [options]);

  // Whether all items are currently selected
  const isAllSelected = useMemo(() => {
    return allOptionValues.length > 0 && allOptionValues.every((v) => selectedValues.includes(v));
  }, [allOptionValues, selectedValues]);

  // Selected option for single select
  const selectedOption = useMemo(() => {
    return options.find((opt) => String(opt.value) === String(value));
  }, [options, value]);

  // Display label for trigger
  const displayLabel = useMemo(() => {
    if (isMulti) {
      if (selectedValues.length === 0) {
        return placeholder || "Select option...";
      }
      if (isAllSelected) {
        return `All Selected (${selectedValues.length})`;
      }
      if (selectedValues.length === 1) {
        const opt = options.find((o) => String(o.value) === selectedValues[0]);
        return opt ? (opt.subLabel || opt.label) : selectedValues[0];
      }
      if (selectedValues.length === 2) {
        const first = options.find((o) => String(o.value) === selectedValues[0])?.subLabel || options.find((o) => String(o.value) === selectedValues[0])?.label || selectedValues[0];
        const second = options.find((o) => String(o.value) === selectedValues[1])?.subLabel || options.find((o) => String(o.value) === selectedValues[1])?.label || selectedValues[1];
        return `${first}, ${second}`;
      }
      return `${selectedValues.length} Selected`;
    }
    return selectedOption ? selectedOption.label : placeholder;
  }, [isMulti, selectedValues, isAllSelected, options, selectedOption, placeholder]);

  // Determine if search should be enabled automatically when options > 7
  const isSearchActive = searchable !== undefined ? searchable : options.length > 7;

  // Filter options based on query
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  // Calculate fixed position on screen
  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 300 && spaceAbove > spaceBelow;

    const top = openUpward ? undefined : rect.bottom + 6;
    const bottom = openUpward ? window.innerHeight - rect.top + 6 : undefined;
    let left: number | undefined = rect.left;
    let right: number | undefined = undefined;

    if (align === "right" || rect.left + 350 > window.innerWidth) {
      left = undefined;
      right = Math.max(12, window.innerWidth - rect.right);
    } else {
      left = Math.max(12, rect.left);
    }

    setMenuStyle({
      position: "fixed",
      top: top !== undefined ? `${top}px` : undefined,
      bottom: bottom !== undefined ? `${bottom}px` : undefined,
      left: left !== undefined ? `${left}px` : undefined,
      right: right !== undefined ? `${right}px` : undefined,
      zIndex: 99999,
    });
  };

  // Recalculate position on open, scroll, or resize
  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScrollOrResize = () => {
        updatePosition();
      };
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);
      return () => {
        window.removeEventListener("scroll", handleScrollOrResize, true);
        window.removeEventListener("resize", handleScrollOrResize);
      };
    }
  }, [isOpen]);

  // Click outside to close (checks both trigger and portal menu)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
        setSearchQuery("");
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen && isSearchActive && searchInputRef.current) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen, isSearchActive]);

  const handleSelect = (optValue: string | number) => {
    const strVal = String(optValue);
    if (isMulti) {
      if (strVal === "all") {
        onChange(isAllSelected ? [] : allOptionValues);
        return;
      }
      let next: string[];
      if (selectedValues.includes(strVal)) {
        next = selectedValues.filter((v) => v !== strVal);
      } else {
        next = [...selectedValues, strVal];
      }
      onChange(next);
      return;
    }

    onChange(optValue);
    setIsOpen(false);
    setSearchQuery("");
  };

  return (
    <div className={twMerge("relative inline-block text-left", className)}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={displayLabel}
        onClick={() => setIsOpen((prev) => !prev)}
        className={twMerge(
          clsx(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 cursor-pointer shadow-2xs select-none",
            "focus:outline-hidden focus:ring-2",
            currentTheme.trigger,
            isOpen && "ring-2 shadow-md",
            disabled && "opacity-50 cursor-not-allowed pointer-events-none"
          )
        )}
      >
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        {prefix && <span className={clsx("text-[10px] uppercase tracking-wider", currentTheme.prefix)}>{prefix}</span>}
        
        <span className="truncate max-w-[160px] sm:max-w-[240px] text-slate-900 dark:text-white font-bold" title={displayLabel}>
          {displayLabel}
        </span>

        <ChevronDown
          className={clsx(
            "w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ml-0.5",
            isOpen && "rotate-180 text-slate-700 dark:text-slate-200"
          )}
        />
      </button>

      {/* Floating Glass Dropdown Menu Portal (Directly in document.body) */}
      {isOpen && mounted && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className={twMerge(
              clsx(
                "rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85)] p-1.5 animate-in fade-in zoom-in-95 duration-100 min-w-[280px] sm:min-w-[340px]",
                dropdownWidth || "w-max max-w-md sm:max-w-lg"
              )
            )}
          >
            {/* Search Header if enabled */}
            {(isSearchActive || isMulti) && (
              <div className="px-1.5 pt-1 pb-1.5 border-b border-slate-100 dark:border-slate-800 mb-1 space-y-1.5">
                {isSearchActive && (
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-blue-500 focus:outline-hidden text-slate-900 dark:text-white font-medium placeholder:text-slate-400"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {isMulti && (
                  <div className="flex items-center justify-between text-[11px] px-1 text-slate-500">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {isAllSelected
                        ? `All Selected (${selectedValues.length})`
                        : selectedValues.length === 0
                        ? "0 items selected"
                        : `${selectedValues.length} item${selectedValues.length > 1 ? "s" : ""} selected`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onChange(isAllSelected ? [] : allOptionValues)}
                        className="text-[#065fd4] hover:underline font-bold cursor-pointer"
                      >
                        {isAllSelected ? "Deselect All" : "Select All"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Options List */}
            <div className="max-h-64 overflow-y-auto custom-scrollbar space-y-0.5">
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400 font-mono">
                  No matching options found
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const strVal = String(opt.value);
                  const isSelected = isMulti
                    ? selectedValues.includes(strVal)
                    : strVal === String(value);

                  return (
                    <div
                      key={String(opt.value)}
                      onClick={() => handleSelect(opt.value)}
                      title={opt.label}
                      className={twMerge(
                        clsx(
                          "flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs cursor-pointer transition-all duration-100 select-none group relative",
                          isSelected
                            ? currentTheme.activeItem
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/90"
                        )
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {isMulti && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            className="w-3.5 h-3.5 rounded text-[#065fd4] accent-[#065fd4] border-slate-300 dark:border-slate-700 pointer-events-none shrink-0"
                          />
                        )}
                        {opt.icon && <span className="shrink-0 flex items-center">{opt.icon}</span>}
                        <div className="min-w-0 flex-1">
                          <p className={clsx("truncate text-xs", isSelected ? "font-bold" : "font-medium")} title={opt.label}>
                            {opt.label}
                          </p>
                          {opt.subLabel && (
                            <p className="text-[10px] text-slate-400 truncate mt-0.5 font-mono">
                              {opt.subLabel}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {opt.badge && (
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-mono border border-slate-200/60 dark:border-slate-700/60">
                            {opt.badge}
                          </span>
                        )}
                        {!isMulti && isSelected && (
                          <Check className={clsx("w-4 h-4 shrink-0", currentTheme.check)} />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
