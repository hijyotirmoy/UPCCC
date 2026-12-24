"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { LoginModal } from "@/components/auth/LoginModal";
import {
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Bell,
  Users,
  Database,
  BarChart3,
  UploadCloud,
  Settings,
  LogOut,
  LogIn,
  ChevronDown,
  Lock,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  MapPin,
  Globe,
  Home,
  PhoneCall,
  GitCompare,
  User,
  LayoutDashboard,
  Megaphone,
  HeartPulse,
  Building2,
} from "lucide-react";

export const Navbar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, isLoggedIn, logout, openLoginModal, isMasterAdmin } = useAuth();
  const { sidebarOpen, setSidebarOpen, toggleSidebar } = useSidebar();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const effectiveLoggedIn = mounted ? isLoggedIn : false;
  const effectiveUser = mounted ? user : null;
  const effectiveIsMasterAdmin = mounted ? isMasterAdmin : false;

  const handleNavLinkClick = (e: React.MouseEvent, item: { href: string; requiresAuth: boolean }) => {
    if (item.requiresAuth && !effectiveLoggedIn) {
      e.preventDefault();
      setSidebarOpen(false);
      openLoginModal();
      return;
    }
    setSidebarOpen(false);
  };

  interface NavItem {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    requiresAuth: boolean;
    pageKey?: string;
  }

  const primaryNavLinks = useMemo<NavItem[]>(() => {
    if (!effectiveLoggedIn) {
      return [
        { label: "Calls Dashboard", href: "/", icon: LayoutDashboard, color: "text-rose-600", requiresAuth: false, pageKey: "admin_dashboard" },
      ];
    }
    return [
      { label: "Calls Dashboard", href: "/", icon: LayoutDashboard, color: "text-rose-600", requiresAuth: false, pageKey: "admin_dashboard" },
      { label: "Campaign", href: "/campaign", icon: Megaphone, color: "text-emerald-600", requiresAuth: true, pageKey: "campaign" },
      { label: "C-Zentrix", href: "/czentrix", icon: PhoneCall, color: "text-blue-600", requiresAuth: true, pageKey: "czentrix" },
    ];
  }, [effectiveLoggedIn]);

  const secondaryNavLinks = useMemo<NavItem[]>(() => {
    if (!effectiveLoggedIn) {
      return [];
    }
    return [
      { label: "Survey Data", href: "/survey-data", icon: Database, color: "text-teal-600", requiresAuth: true, pageKey: "survey_data" },
      { label: "Upload", href: "/upload", icon: UploadCloud, color: "text-indigo-600", requiresAuth: true, pageKey: "upload" },
      { label: "Profile", href: "/profile", icon: User, color: "text-blue-600", requiresAuth: true },
      { label: "Settings", href: "/settings", icon: Settings, color: "text-slate-600", requiresAuth: true },
    ];
  }, [effectiveLoggedIn]);

  const connectedSites = [
    {
      label: "EKMS Portal",
      href: "https://ekms.in",
      domain: "ekms.in",
      imageSrc: "/ekms-logo.png",
      fallbackIcon: Globe,
      color: "text-emerald-600",
    },
    {
      label: "EKMS Map",
      href: "https://map.ekms.in",
      domain: "map.ekms.in",
      imageSrc: "/map-logo.png",
      fallbackIcon: MapPin,
      color: "text-emerald-600",
    },
    {
      label: "EKMS Data",
      href: "https://data.ekms.in",
      domain: "data.ekms.in",
      imageSrc: "/data-logo.png",
      fallbackIcon: Database,
      color: "text-emerald-600",
    },
    {
      label: "EKMS DPD",
      href: "https://dpd.ekms.in",
      domain: "dpd.ekms.in",
      imageSrc: "/dpd-logo.png",
      fallbackIcon: Building2,
      color: "text-amber-600",
    },
  ];

  return (
    <>
      {/* Top Header - Slightly taller h-16 (64px) to showcase the UP ESIC emblem */}
      <header className="fixed top-0 left-0 right-0 z-50 w-full h-16 bg-white dark:bg-[#0f172a] border-b border-slate-200 dark:border-slate-800 shadow-xs select-none">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-2 sm:gap-6">
          
          {/* 1. Left Edge: Hamburger Menu + Brand Logo + Title + Subtitle */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
            {/* Hamburger Button */}
            <button
              onClick={toggleSidebar}
              className="p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Toggle Navigation Menu"
              aria-label="Toggle Navigation Menu"
            >
              <Menu className="w-5 h-5 text-slate-600 dark:text-slate-300" />
            </button>

            {/* Logo and Name with Subtitle (Exact sizing matching EKMS 3.0) */}
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
              <img
                src="/up-logo.png"
                alt="UP CCC - Uttar Pradesh Care Coordination Centre"
                className="w-11 h-11 object-contain group-hover:scale-105 transition-transform shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-[14px] sm:text-[15px] text-slate-900 dark:text-white leading-tight tracking-tight truncate">
                  UP CCC
                </span>
                <span className="text-[8.5px] sm:text-[9px] font-semibold tracking-wider text-[#065fd4] dark:text-blue-400 uppercase leading-none mt-0.5 truncate">
                  Uttar Pradesh Care Coordination Centre
                </span>
              </div>
            </Link>
          </div>

          {/* 2. Right Controls: UP Gov Emblem + Theme Toggle + Sign In / User Chip */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Uttar Pradesh Government Emblem */}
            <img
              src="/up-gov-logo.png"
              alt="Government of Uttar Pradesh"
              className="w-12 h-12 object-contain rounded-full bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
            />

            {/* Theme Toggle (Sun/Moon) */}
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            >
              {mounted ? (
                theme === "light" ? <Moon className="w-4 h-4 text-slate-700" /> : <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <span className="w-4 h-4 inline-block" />
              )}
            </button>

            {/* Sign In Button / Admin User Chip */}
            {effectiveLoggedIn && effectiveUser && effectiveUser.email ? (
              <Link
                href="/profile"
                className="flex items-center gap-1.5 sm:gap-2 p-1 pl-1.5 sm:pl-2.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-2xs cursor-pointer group"
                title="Open Profile"
              >
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {effectiveUser.name}
                </span>
                <div className="w-7 h-7 rounded-full bg-[#065fd4] text-white flex items-center justify-center font-bold text-xs shadow-xs group-hover:ring-2 group-hover:ring-blue-400/50 transition-all">
                  {effectiveUser.avatarInitial}
                </div>
              </Link>
            ) : (
              <button
                onClick={openLoginModal}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border border-blue-200 dark:border-blue-800/80 bg-white dark:bg-slate-900 text-[#065fd4] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 transition-colors shadow-2xs cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#065fd4] dark:text-blue-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Drawer Backdrop - Hidden on desktop so the page squeezes instead of being dimmed */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 top-16 bg-black/50 z-40 lg:hidden backdrop-blur-2xs transition-opacity animate-in fade-in duration-200"
        />
      )}

      {/* ====================================================
          FULL DRAWER SIDEBAR (DESIGN MATCHING EKMS 3.0)
          ==================================================== */}
      <aside
        className={`fixed top-16 left-0 bottom-0 w-64 bg-white dark:bg-[#0b1329] border-r border-slate-200 dark:border-slate-800 z-40 transform transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-transform shadow-lg overflow-y-auto select-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col min-h-full py-3 divide-y divide-slate-100 dark:divide-slate-800/80">
          <div className="flex-1">
            {/* 1. Navigation Menu */}
            <div className="px-2 space-y-1 pb-3">
              <div className="px-3 pb-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Navigation Menu
              </div>

              {primaryNavLinks.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(e) => handleNavLinkClick(e, item)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                      isActive
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon className={`w-5 h-5 ${item.color} group-hover:scale-110 transition-transform shrink-0`} />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* 2. Secondary Navigation: Admin Controls (Profile, Settings) */}
            {secondaryNavLinks.length > 0 && (
              <div className="pt-3 px-2 space-y-1 pb-3">
                <div className="px-3 pb-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Admin Controls
                </div>

                {secondaryNavLinks.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={(e) => handleNavLinkClick(e, item)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                        isActive
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Icon className={`w-5 h-5 ${item.color} group-hover:scale-110 transition-transform shrink-0`} />
                        <span className="truncate">{item.label}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {/* 3. Connected Sites Section (ECOSYSTEM) - Visible only when logged in */}
            {effectiveLoggedIn && (
              <div className="pt-3 px-2 space-y-1 pb-2">
                <div className="px-3 pb-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <span>Connected Sites</span>
                  <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-bold px-1.5 py-0.5 rounded">
                    ECOSYSTEM
                  </span>
                </div>

                {connectedSites.map((site) => {
                  const FallbackIcon = site.fallbackIcon;
                  return (
                    <a
                      key={site.href}
                      href={site.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-3.5 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white transition-all group"
                      title={`Open ${site.label} (${site.domain})`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {site.imageSrc ? (
                          <div className="w-5 h-5 rounded-full overflow-hidden flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform bg-slate-50 dark:bg-slate-800">
                            <img
                              src={site.imageSrc}
                              alt={site.label}
                              width={20}
                              height={20}
                              className="w-5 h-5 object-contain shrink-0"
                              style={{ width: "20px", height: "20px", maxWidth: "20px", maxHeight: "20px" }}
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          </div>
                        ) : (
                          <FallbackIcon
                            className={`w-5 h-5 ${site.color} group-hover:scale-110 transition-transform shrink-0`}
                          />
                        )}
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 transition-colors truncate leading-tight">
                            {site.label}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono truncate leading-tight">
                            {site.domain}
                          </span>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 shrink-0 ml-2" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Footer at the very bottom - matching EKMS 3.0 with Contact Us, Privacy, Terms */}
          <div className="p-4 pt-3 pb-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed select-none">
            <div className="font-semibold text-slate-700 dark:text-slate-300">© 2026 EKMS</div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 mt-1.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
              <Link
                href="/contact"
                onClick={() => setSidebarOpen(false)}
                className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition"
              >
                Contact Us
              </Link>
              <span>•</span>
              <Link
                href="/privacy"
                onClick={() => setSidebarOpen(false)}
                className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition"
              >
                Privacy
              </Link>
              <span>•</span>
              <Link
                href="/terms"
                onClick={() => setSidebarOpen(false)}
                className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition"
              >
                Terms
              </Link>
            </div>
            <div className="text-[10px] text-slate-400 mt-1">
              Designed &amp; Developed by{" "}
              <a
                href="https://jyotirmoychoudhury.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                Jyotirmoy Choudhury
              </a>
            </div>
          </div>
        </div>
      </aside>

      {/* Admin Login Modal */}
      <LoginModal />
    </>
  );
};
