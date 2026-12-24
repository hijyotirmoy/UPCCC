"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { Navbar } from "@/components/layout/Navbar";
import { AmbientBackground } from "@/components/ui/AmbientBackground";
import AppLoader from "@/components/common/AppLoader";
import PageTitleUpdater from "@/components/common/PageTitleUpdater";

export default function AppLayoutWrapper({ children }: { children: React.ReactNode }) {
  const { sidebarOpen } = useSidebar();
  const pathname = usePathname();
  const [routeProgress, setRouteProgress] = useState<number>(0);

  useEffect(() => {
    setRouteProgress(35);
    const t1 = setTimeout(() => setRouteProgress(85), 60);
    const t2 = setTimeout(() => setRouteProgress(100), 180);
    const t3 = setTimeout(() => setRouteProgress(0), 340);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [pathname]);

  return (
    <>
      <PageTitleUpdater />
      <AppLoader />
      {/* Smooth Top Route Transition Progress Bar */}
      {routeProgress > 0 && (
        <div className="fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none">
          <div
            className="h-full bg-gradient-to-r from-[#065fd4] via-teal-400 to-indigo-500 transition-all duration-150 ease-out shadow-xs shadow-blue-500/40"
            style={{ width: `${routeProgress}%` }}
          />
        </div>
      )}
      <AmbientBackground />
      <Navbar />

      {/* Main Content Area - Squeezes with lg:pl-64 in lockstep cubic-bezier curve; pt-[68px] keeps content below fixed 56px header (matching EKMS 3.0) */}
      <main
        className={`relative z-10 flex-1 w-full overflow-x-hidden transition-[padding-left] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] min-h-[calc(100vh-64px)] pt-[76px] pb-8 ${
          sidebarOpen ? "lg:pl-64" : "lg:pl-0"
        }`}
      >
        <div key={pathname} className="w-full px-4 sm:px-8 lg:px-10 min-w-0 animate-in fade-in duration-200">
          {children}
        </div>
      </main>

      {/* Bottom-Right Prototype Pill */}
      <div className="fixed bottom-6 right-6 z-40 pointer-events-none select-none">
        <div className="inline-flex items-center gap-3 px-7 py-3.5 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-amber-400/90 dark:border-amber-600/80 shadow-2xl text-base sm:text-lg font-black tracking-wide text-slate-900 dark:text-white">
          <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse shrink-0" />
          <span>This is a Prototype</span>
        </div>
      </div>
    </>
  );
}
